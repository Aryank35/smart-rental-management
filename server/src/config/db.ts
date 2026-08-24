import dns from 'node:dns'
import mongoose from 'mongoose'
import { env } from './env.js'
import { User } from '../models/User.js'

/** Connect to MongoDB. Throws (and the caller exits) if the connection fails. */
export async function connectDB() {
  // Override DNS resolvers when configured — works around `querySrv
  // ECONNREFUSED` on ISPs/routers that block Node's SRV lookups.
  if (env.dnsServers.length > 0) {
    dns.setServers(env.dnsServers)
    console.log(`🔧 Using custom DNS servers: ${env.dnsServers.join(', ')}`)
  }

  mongoose.set('strictQuery', true)
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 15000,
  })
  const { host, name } = mongoose.connection
  console.log(`✅ MongoDB connected → ${host}/${name}`)

  // The old `email` index was unique-and-required; email is now optional, so the
  // index has to be rebuilt as a partial one or a second user without an email
  // would be rejected. syncIndexes() drops and recreates only what changed.
  try {
    await User.syncIndexes()
  } catch (err) {
    console.warn('⚠️  Could not sync User indexes:', err)
  }
}
