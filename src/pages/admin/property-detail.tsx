import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ArrowLeft, MapPin, Plus, Search, Trash2, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import { PageContainer } from "@/components/layout/page-container";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";
import {
  createUnit,
  deleteProperty,
  deleteUnit,
  updateUnit,
} from "@/features/admin/api";
import { adminKeys, useProperty } from "@/features/admin/queries";
import { PropertyFormModal } from "./components/property-form-modal";
import { unitSchema, type UnitInput } from "@/features/admin/schemas";
import {
  AMENITY_OPTIONS,
  furnishingLabels,
  propertyTypeLabels,
  unitStatusBadge,
} from "@/features/admin/utils";
import { toast } from "@/hooks/use-toast";
import { cn, formatCurrency } from "@/lib/utils";
import { ErrorState } from "./components/admin-ui";

export function AdminPropertyDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const property = useProperty(id);
  const [unitModal, setUnitModal] = useState(false);
  const [unitToEdit, setUnitToEdit] = useState<
    (UnitInput & { id: string }) | null
  >(null);
  const [deletePropOpen, setDeletePropOpen] = useState(false);
  const [editPropOpen, setEditPropOpen] = useState(false);
  const [unitToDelete, setUnitToDelete] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [unitQuery, setUnitQuery] = useState("");

  const filteredUnits = useMemo(() => {
    const units = property.data?.units ?? [];
    const q = unitQuery.trim().toLowerCase();
    if (!q) return units;
    return units.filter((u) =>
      [u.label, u.status, u.tenantName ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [property.data?.units, unitQuery]);

  const removeProperty = useMutation({
    mutationFn: () => deleteProperty(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.properties() });
      toast.success("Property deleted.");
      navigate("/admin/properties");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const removeUnit = useMutation({
    mutationFn: (unitId: string) => deleteUnit(unitId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.property(id) });
      queryClient.invalidateQueries({ queryKey: adminKeys.properties() });
      toast.success("Unit removed.");
      setUnitToDelete(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <PageContainer
      title={property.data?.name ?? "Property"}
      description={
        property.data ? propertyTypeLabels[property.data.type] : undefined
      }
      actions={
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin/properties">
              <ArrowLeft className="size-4" />
              Back
            </Link>
          </Button>
          <Button onClick={() => setUnitModal(true)}>
            <Plus className="size-4" />
            Add unit
          </Button>
        </div>
      }
    >
      {property.isError ? (
        <ErrorState
          onRetry={property.refetch}
          message="Couldn’t load this property."
        />
      ) : property.isLoading || !property.data ? (
        <div className="space-y-4">
          <Skeleton className="h-[96px] rounded-lg" />
          <Skeleton className="h-[320px] rounded-lg" />
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0" />
                <span>
                  {property.data.addressLine}, {property.data.city}
                  {property.data.state ? `, ${property.data.state}` : ""}{" "}
                  {property.data.pincode}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditPropOpen(true)}
                >
                  <Pencil className="size-4" />
                  Edit property
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeletePropOpen(true)}
                >
                  <Trash2 className="size-4" />
                  Delete property
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">
                Units ({property.data.units.length})
              </CardTitle>
              {property.data.units.length > 0 && (
                <div className="w-full sm:max-w-xs">
                  <Input
                    placeholder="Search units…"
                    leadingIcon={<Search />}
                    value={unitQuery}
                    onChange={(e) => setUnitQuery(e.target.value)}
                  />
                </div>
              )}
            </CardHeader>
            <CardContent>
              {property.data.units.length === 0 ? (
                <EmptyState
                  icon={Plus}
                  title="No units yet"
                  description="Add units so you can assign tenants to them."
                  action={
                    <Button onClick={() => setUnitModal(true)}>Add unit</Button>
                  }
                  className="py-10"
                />
              ) : filteredUnits.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No matching units"
                  description="Try a different search."
                  className="py-10"
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Unit</TableHead>
                        <TableHead className="hidden sm:table-cell">
                          Floor
                        </TableHead>
                        <TableHead className="hidden md:table-cell">
                          Config
                        </TableHead>
                        <TableHead className="hidden lg:table-cell">
                          Facilities
                        </TableHead>
                        <TableHead className="text-right">Rent</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Tenant</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUnits.map((u) => {
                        const status = unitStatusBadge(u.status);
                        return (
                          <TableRow key={u.id}>
                            <TableCell className="font-medium">
                              {u.label}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              {u.floor}
                            </TableCell>
                            <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                              {u.bedrooms}BHK · {u.bathrooms} bath
                            </TableCell>
                            <TableCell className="hidden lg:table-cell">
                              <span className="text-xs text-muted-foreground">
                                {furnishingLabels[u.furnished]}
                              </span>
                              {u.amenities.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {u.amenities.slice(0, 3).map((a) => (
                                    <Badge
                                      key={a}
                                      variant="outline"
                                      className="text-[10px]"
                                    >
                                      {a}
                                    </Badge>
                                  ))}
                                  {u.amenities.length > 3 && (
                                    <span className="text-[10px] text-muted-foreground">
                                      +{u.amenities.length - 3}
                                    </span>
                                  )}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCurrency(u.rentAmount)}
                            </TableCell>
                            <TableCell>
                              <Badge variant={status.variant}>
                                {status.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {u.tenantName ?? "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                {/* Edit */}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  onClick={() => {
                                    setUnitToEdit({
                                      id: u.id,
                                      label: u.label,
                                      floor: u.floor,
                                      bedrooms: u.bedrooms,
                                      bathrooms: u.bathrooms,
                                      sizeSqft: u.sizeSqft,
                                      rentAmount: u.rentAmount,
                                      depositAmount: u.depositAmount,
                                      furnished: u.furnished,
                                      amenities: u.amenities,
                                    });

                                    setUnitModal(true);
                                  }}
                                  aria-label="Edit unit"
                                >
                                  <Pencil className="size-4" />
                                </Button>

                                {/* Delete */}
                                {u.status !== "occupied" && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-8 text-destructive hover:text-destructive"
                                    onClick={() =>
                                      setUnitToDelete({
                                        id: u.id,
                                        label: u.label,
                                      })
                                    }
                                    aria-label="Delete unit"
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {property.data && (
        <PropertyFormModal
          open={editPropOpen}
          onOpenChange={setEditPropOpen}
          property={{
            id,
            name: property.data.name,
            type: property.data.type,
            addressLine: property.data.addressLine,
            city: property.data.city,
            state: property.data.state,
            pincode: property.data.pincode,
            notes: property.data.notes,
          }}
        />
      )}

      <UnitFormModal
        propertyId={id}
        unit={unitToEdit}
        open={unitModal}
        onOpenChange={(open) => {
          setUnitModal(open);

          if (!open) {
            setUnitToEdit(null);
          }
        }}
      />

      <ConfirmDeleteModal
        open={deletePropOpen}
        onOpenChange={setDeletePropOpen}
        onConfirm={() => removeProperty.mutate()}
        loading={removeProperty.isPending}
        title="Delete this property?"
        itemLabel={property.data?.name}
        description="This permanently deletes the property and all its vacant units. Occupied units block deletion."
        actionLabel="Delete property"
      />
      <ConfirmDeleteModal
        open={!!unitToDelete}
        onOpenChange={(o) => !o && setUnitToDelete(null)}
        onConfirm={() => unitToDelete && removeUnit.mutate(unitToDelete.id)}
        loading={removeUnit.isPending}
        title="Delete this unit?"
        itemLabel={unitToDelete ? `Unit ${unitToDelete.label}` : undefined}
        actionLabel="Delete unit"
      />
    </PageContainer>
  );
}

function UnitFormModal({
  propertyId,
  unit,
  open,
  onOpenChange,
}: {
  propertyId: string;
  unit: (UnitInput & { id: string }) | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<UnitInput>({
    resolver: zodResolver(unitSchema),
    defaultValues: {
      label: "",
      floor: 1,
      bedrooms: 2,
      bathrooms: 1,
      sizeSqft: 0,
      rentAmount: 0,
      depositAmount: 0,
      furnished: "unfurnished",
      amenities: [],
    },
  });

  useEffect(() => {
    if (unit) {
      reset({
        label: unit.label,
        floor: unit.floor,
        bedrooms: unit.bedrooms,
        bathrooms: unit.bathrooms,
        sizeSqft: unit.sizeSqft,
        rentAmount: unit.rentAmount,
        depositAmount: unit.depositAmount,
        furnished: unit.furnished,
        amenities: unit.amenities,
      });
    } else {
      reset({
        label: "",
        floor: 1,
        bedrooms: 2,
        bathrooms: 1,
        sizeSqft: 0,
        rentAmount: 0,
        depositAmount: 0,
        furnished: "unfurnished",
        amenities: [],
      });
    }
  }, [unit, reset]);

  const amenities = watch("amenities") ?? [];
  const toggleAmenity = (a: string) =>
    setValue(
      "amenities",
      amenities.includes(a)
        ? amenities.filter((x) => x !== a)
        : [...amenities, a],
      {
        shouldDirty: true,
      },
    );

  const mutation = useMutation({
    mutationFn: (input: UnitInput) =>
      unit ? updateUnit(unit.id, input) : createUnit(propertyId, input),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminKeys.property(propertyId),
      });

      queryClient.invalidateQueries({
        queryKey: adminKeys.properties(),
      });

      queryClient.invalidateQueries({
        queryKey: adminKeys.dashboard(),
      });

      toast.success(unit ? "Unit updated." : "Unit added.");

      reset();
      onOpenChange(false);
    },

    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>{unit ? "Edit unit" : "Add unit"}</ModalTitle>
          <ModalDescription>
            {unit
              ? "Update the details of this rental unit."
              : "Define a rentable unit inside this property."}
          </ModalDescription>
        </ModalHeader>
        <form
          className="space-y-4"
          onSubmit={handleSubmit((d) => mutation.mutate(d))}
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Unit label"
              htmlFor="label"
              required
              error={errors.label?.message}
            >
              <Input
                id="label"
                placeholder="101"
                error={!!errors.label}
                {...register("label")}
              />
            </FormField>
            <FormField
              label="Floor"
              htmlFor="floor"
              error={errors.floor?.message}
            >
              <Input id="floor" type="number" {...register("floor")} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              label="Bedrooms"
              htmlFor="bedrooms"
              error={errors.bedrooms?.message}
            >
              <Input id="bedrooms" type="number" {...register("bedrooms")} />
            </FormField>
            <FormField
              label="Bathrooms"
              htmlFor="bathrooms"
              error={errors.bathrooms?.message}
            >
              <Input id="bathrooms" type="number" {...register("bathrooms")} />
            </FormField>
            <FormField
              label="Size (sqft)"
              htmlFor="sizeSqft"
              error={errors.sizeSqft?.message}
            >
              <Input id="sizeSqft" type="number" {...register("sizeSqft")} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Monthly rent (₹)"
              htmlFor="rentAmount"
              required
              error={errors.rentAmount?.message}
            >
              <Input
                id="rentAmount"
                type="number"
                placeholder="16000"
                error={!!errors.rentAmount}
                {...register("rentAmount")}
              />
            </FormField>
            <FormField
              label="Deposit (₹)"
              htmlFor="depositAmount"
              error={errors.depositAmount?.message}
            >
              <Input
                id="depositAmount"
                type="number"
                placeholder="32000"
                {...register("depositAmount")}
              />
            </FormField>
          </div>

          <FormField label="Furnishing">
            <Select
              value={watch("furnished")}
              onValueChange={(v) =>
                setValue("furnished", v as UnitInput["furnished"])
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(furnishingLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Amenities / facilities">
            <div className="flex flex-wrap gap-2">
              {AMENITY_OPTIONS.map((a) => {
                const active = amenities.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAmenity(a)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </FormField>

          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {unit ? "Save changes" : "Add unit"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
