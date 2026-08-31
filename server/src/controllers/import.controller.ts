import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { Types } from 'mongoose'
import { Property } from '../models/Property.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { User } from '../models/User.js'
import { Organization } from '../models/Organization.js'
import { assertWithinLimit } from '../services/entitlements.js'
import { HttpError } from '../utils/http.js'
import { importSchema, type ImportKind } from '../validation/import.js'

/**
 * Moving an existing portfolio in from a spreadsheet.
 *
 * Two passes, always: a **preview** that validates every row and changes
 * nothing, then a **commit** that writes only the rows the preview accepted.
 * An importer that fails halfway through leaves a landlord with a half-built
 * workspace and no idea which half — so nothing is written until every row has
 * been judged, and each row reports its own verdict rather than the file
 * failing as a whole.
 */

export interface RowVerdict {
  /** 1-based row number as it appears in the spreadsheet, header excluded. */
  row: number
  /** What the row will do: create it, skip it, or nothing because it is bad. */
  action: 'create' | 'skip' | 'error'
  /** Why it is being skipped or rejected, in the owner's words. */
  message: string
  /** The parsed values, echoed so the preview table can show them. */
  values: Record<string, string | number>
}

/** The columns each kind expects, in the order a template writes them. */
export const IMPORT_COLUMNS: Record<ImportKind, { key: string; label: string; required?: boolean }[]> =
  {
    properties: [
      { key: 'name', label: 'Property name', required: true },
      { key: 'type', label: 'Type (apartment/independent-house/pg/commercial)' },
      { key: 'addressLine', label: 'Address', required: true },
      { key: 'city', label: 'City', required: true },
      { key: 'state', label: 'State' },
      { key: 'pincode', label: 'Pincode' },
    ],
    units: [
      { key: 'propertyName', label: 'Property name', required: true },
      { key: 'label', label: 'Unit label', required: true },
      { key: 'floor', label: 'Floor' },
      { key: 'bedrooms', label: 'Bedrooms' },
      { key: 'bathrooms', label: 'Bathrooms' },
      { key: 'rentAmount', label: 'Monthly rent', required: true },
      { key: 'depositAmount', label: 'Deposit' },
    ],
    tenants: [
      { key: 'name', label: 'Tenant name', required: true },
      { key: 'referenceName', label: 'Reference name (your own nickname)' },
      { key: 'phone', label: 'Phone', required: true },
      { key: 'email', label: 'Email' },
      { key: 'propertyName', label: 'Property name', required: true },
      { key: 'unitLabel', label: 'Unit label', required: true },
      { key: 'monthlyRent', label: 'Monthly rent' },
      { key: 'securityDeposit', label: 'Deposit' },
      { key: 'password', label: 'Temporary password', required: true },
    ],
  }

const PROPERTY_TYPES = ['apartment', 'independent-house', 'pg', 'commercial']

const text = (v: unknown) => String(v ?? '').trim()
const num = (v: unknown) => {
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const normalizePhone = (v: string) => v.replace(/^(\+91|0)/, '').replace(/\s|-/g, '')

function orgId(req: Request) {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session.')
  return new Types.ObjectId(org)
}

/**
 * Judge every row without writing anything.
 *
 * Duplicates are reported as `skip` rather than `error`: re-importing the same
 * sheet after fixing three rows is the normal way people use an importer, and
 * it should not be an error to have already imported the other forty.
 */
async function judge(
  org: Types.ObjectId,
  kind: ImportKind,
  rows: Record<string, unknown>[]
): Promise<RowVerdict[]> {
  const verdicts: RowVerdict[] = []

  // Everything already in the workspace, plus everything accepted earlier in
  // this same file — so a sheet that lists the same unit twice is caught too.
  const [properties, units, users] = await Promise.all([
    Property.find({ org }).select('name'),
    Unit.find({ org }).select('label property'),
    User.find({ org }).select('phone email'),
  ])

  const propertyByName = new Map(properties.map((p) => [p.name.trim().toLowerCase(), p]))
  const unitKeys = new Set(
    units.map((u) => `${u.property?.toString() ?? ''}::${u.label.trim().toLowerCase()}`)
  )
  const phones = new Set(users.map((u) => u.phone))
  const emails = new Set(users.filter((u) => u.email).map((u) => u.email as string))

  const seen = new Set<string>()

  rows.forEach((raw, i) => {
    const row = i + 1
    const add = (action: RowVerdict['action'], message: string, values: RowVerdict['values']) =>
      verdicts.push({ row, action, message, values })

    if (kind === 'properties') {
      const name = text(raw.name)
      const values = {
        name,
        type: text(raw.type) || 'apartment',
        addressLine: text(raw.addressLine),
        city: text(raw.city),
        state: text(raw.state),
        pincode: text(raw.pincode),
      }
      if (name.length < 2) return add('error', 'A property name is required', values)
      if (!values.addressLine) return add('error', 'An address is required', values)
      if (!values.city) return add('error', 'A city is required', values)
      if (!PROPERTY_TYPES.includes(values.type)) {
        return add('error', `Type must be one of: ${PROPERTY_TYPES.join(', ')}`, values)
      }
      const key = name.toLowerCase()
      if (propertyByName.has(key) || seen.has(`p:${key}`)) {
        return add('skip', 'A property with this name already exists', values)
      }
      seen.add(`p:${key}`)
      return add('create', '', values)
    }

    if (kind === 'units') {
      const propertyName = text(raw.propertyName)
      const label = text(raw.label)
      const values = {
        propertyName,
        label,
        floor: num(raw.floor),
        bedrooms: num(raw.bedrooms) || 1,
        bathrooms: num(raw.bathrooms) || 1,
        rentAmount: num(raw.rentAmount),
        depositAmount: num(raw.depositAmount),
      }
      if (!propertyName) return add('error', 'A property name is required', values)
      if (!label) return add('error', 'A unit label is required', values)
      if (values.rentAmount <= 0) return add('error', 'Monthly rent must be above zero', values)

      const property = propertyByName.get(propertyName.toLowerCase())
      if (!property) {
        return add('error', `No property called "${propertyName}" — import properties first`, values)
      }
      const key = `${property._id.toString()}::${label.toLowerCase()}`
      if (unitKeys.has(key) || seen.has(`u:${key}`)) {
        return add('skip', 'This unit already exists in that property', values)
      }
      seen.add(`u:${key}`)
      return add('create', '', values)
    }

    // tenants
    const name = text(raw.name)
    const phone = normalizePhone(text(raw.phone))
    const email = text(raw.email).toLowerCase()
    const propertyName = text(raw.propertyName)
    const unitLabel = text(raw.unitLabel)
    const values = {
      name,
      referenceName: text(raw.referenceName),
      phone,
      email,
      propertyName,
      unitLabel,
      monthlyRent: num(raw.monthlyRent),
      securityDeposit: num(raw.securityDeposit),
      password: text(raw.password) ? '••••••' : '',
    }

    if (name.length < 2) return add('error', 'A tenant name is required', values)
    if (!/^[6-9]\d{9}$/.test(phone)) return add('error', 'Enter a valid 10-digit phone', values)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return add('error', 'That email is not valid', values)
    }
    if (!text(raw.password)) return add('error', 'A temporary password is required', values)

    const property = propertyByName.get(propertyName.toLowerCase())
    if (!property) {
      return add('error', `No property called "${propertyName}"`, values)
    }
    const unit = units.find(
      (u) =>
        u.property?.toString() === property._id.toString() &&
        u.label.trim().toLowerCase() === unitLabel.toLowerCase()
    )
    if (!unit) return add('error', `No unit "${unitLabel}" in ${propertyName}`, values)

    if (phones.has(phone) || seen.has(`t:${phone}`)) {
      return add('skip', 'Someone already uses that phone number', values)
    }
    if (email && (emails.has(email) || seen.has(`t:${email}`))) {
      return add('skip', 'Someone already uses that email', values)
    }
    if (seen.has(`unit:${unit._id.toString()}`)) {
      return add('error', 'Two tenants in this file share one unit', values)
    }
    seen.add(`t:${phone}`)
    if (email) seen.add(`t:${email}`)
    seen.add(`unit:${unit._id.toString()}`)
    return add('create', '', values)
  })

  return verdicts
}

export async function previewImport(req: Request, res: Response) {
  const org = orgId(req)
  const { kind, rows } = importSchema.parse(req.body)
  const verdicts = await judge(org, kind, rows)

  res.json({
    kind,
    columns: IMPORT_COLUMNS[kind],
    verdicts,
    summary: {
      total: verdicts.length,
      create: verdicts.filter((v) => v.action === 'create').length,
      skip: verdicts.filter((v) => v.action === 'skip').length,
      error: verdicts.filter((v) => v.action === 'error').length,
    },
  })
}

/**
 * Write the rows the preview accepted.
 *
 * Re-judged here rather than trusting the verdicts the client sends back: the
 * workspace may have changed since the preview, and a client is never the
 * authority on whether a row is safe to write.
 */
export async function commitImport(req: Request, res: Response) {
  const org = orgId(req)
  const { kind, rows } = importSchema.parse(req.body)
  const verdicts = await judge(org, kind, rows)
  const accepted = verdicts.filter((v) => v.action === 'create')

  if (accepted.length === 0) {
    throw new HttpError(400, 'Nothing in this file can be imported yet — fix the rows and retry.')
  }

  // The plan's ceiling applies to an import exactly as it does to the Add
  // button; checking once for the whole batch gives a clearer message than
  // failing on row 38 of 50.
  const limitKey = kind === 'properties' ? 'properties' : kind === 'units' ? 'units' : 'tenants'
  await assertWithinLimit(org, limitKey, accepted.length)

  let created = 0

  if (kind === 'properties') {
    await Property.insertMany(
      accepted.map((v) => ({
        org,
        name: v.values.name,
        type: v.values.type,
        addressLine: v.values.addressLine,
        city: v.values.city,
        state: v.values.state,
        pincode: v.values.pincode,
      }))
    )
    created = accepted.length
  }

  if (kind === 'units') {
    const properties = await Property.find({ org }).select('name')
    const byName = new Map(properties.map((p) => [p.name.trim().toLowerCase(), p._id]))
    await Unit.insertMany(
      accepted.map((v) => ({
        org,
        property: byName.get(String(v.values.propertyName).toLowerCase()),
        label: v.values.label,
        floor: v.values.floor,
        bedrooms: v.values.bedrooms,
        bathrooms: v.values.bathrooms,
        rentAmount: v.values.rentAmount,
        depositAmount: v.values.depositAmount,
        status: 'vacant',
      }))
    )
    created = accepted.length
  }

  if (kind === 'tenants') {
    const [organization, properties, units] = await Promise.all([
      Organization.findById(org),
      Property.find({ org }).select('name'),
      Unit.find({ org }).select('label property rentAmount depositAmount furnished amenities'),
    ])
    const byName = new Map(properties.map((p) => [p.name.trim().toLowerCase(), p]))
    const dueDay = organization?.settings?.dueDayOfMonth ?? 5

    for (const v of accepted) {
      const raw = rows[v.row - 1]
      const property = byName.get(String(v.values.propertyName).toLowerCase())
      const unit = units.find(
        (u) =>
          u.property?.toString() === property?._id.toString() &&
          u.label.trim().toLowerCase() === String(v.values.unitLabel).toLowerCase()
      )
      if (!property || !unit) continue

      const user = await User.create({
        name: v.values.name,
        email: v.values.email || undefined,
        phone: v.values.phone,
        passwordHash: await bcrypt.hash(text(raw.password), 10),
        role: 'tenant',
        org,
        profileComplete: false,
      })

      const movedInAt = new Date()
      const agreementEndsAt = new Date(movedInAt)
      agreementEndsAt.setMonth(agreementEndsAt.getMonth() + 11)

      await Tenancy.create({
        user: user._id,
        org,
        referenceName: String(v.values.referenceName ?? ''),
        property: property._id,
        unit: unit._id,
        propertyName: property.name,
        roomNumber: unit.label,
        floor: 0,
        movedInAt,
        agreementEndsAt,
        monthlyRent: Number(v.values.monthlyRent) || unit.rentAmount,
        securityDeposit: Number(v.values.securityDeposit) || unit.depositAmount,
        dueDayOfMonth: dueDay,
        furnished: unit.furnished ?? 'unfurnished',
        amenities: unit.amenities ?? [],
      })

      await Unit.updateOne({ _id: unit._id }, { $set: { status: 'occupied' } })
      created++
    }
  }

  res.status(201).json({
    created,
    skipped: verdicts.filter((v) => v.action === 'skip').length,
    failed: verdicts.filter((v) => v.action === 'error').length,
  })
}

/** A blank sheet with the right headers, so nobody has to guess the format. */
export async function importTemplate(req: Request, res: Response) {
  const kind = String(req.params.kind) as ImportKind
  const columns = IMPORT_COLUMNS[kind]
  if (!columns) throw new HttpError(404, 'No template for that.')
  res.json({ kind, columns })
}
