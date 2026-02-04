import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadBucketCommand, CreateBucketCommand } from '@aws-sdk/client-s3'
import * as fs from 'fs'

const MINIO_ENDPOINT = process.env.MINIO_ENDPOINT || 'https://storage.codevier.com'
const MINIO_ACCESS_KEY = process.env.MINIO_ACCESS_KEY
const MINIO_SECRET_KEY = process.env.MINIO_SECRET_KEY
const MINIO_BUCKET = process.env.MINIO_BUCKET || 'meetings'

// Validate required credentials at startup
if (!MINIO_ACCESS_KEY || !MINIO_SECRET_KEY) {
  console.warn('[MinIO] WARNING: MINIO_ACCESS_KEY and MINIO_SECRET_KEY must be set in environment variables')
}

let s3Client: S3Client | null = null
let bucketVerified = false

function getS3Client(): S3Client {
  if (!MINIO_ACCESS_KEY || !MINIO_SECRET_KEY) {
    throw new Error('MinIO credentials not configured. Set MINIO_ACCESS_KEY and MINIO_SECRET_KEY environment variables.')
  }
  
  if (!s3Client) {
    s3Client = new S3Client({
      endpoint: MINIO_ENDPOINT,
      region: 'us-east-1', // Required but ignored by MinIO
      credentials: {
        accessKeyId: MINIO_ACCESS_KEY,
        secretAccessKey: MINIO_SECRET_KEY,
      },
      forcePathStyle: true, // Required for MinIO
    })
  }
  return s3Client
}

/**
 * Ensure the meetings bucket exists (only checks once)
 */
async function ensureBucket(): Promise<void> {
  if (bucketVerified) return
  
  const s3 = getS3Client()
  try {
    await s3.send(new HeadBucketCommand({ Bucket: MINIO_BUCKET }))
    console.log(`[MinIO] Bucket '${MINIO_BUCKET}' verified`)
    bucketVerified = true
  } catch (err: any) {
    if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
      console.log(`[MinIO] Creating bucket '${MINIO_BUCKET}'...`)
      await s3.send(new CreateBucketCommand({ Bucket: MINIO_BUCKET }))
      console.log(`[MinIO] Bucket '${MINIO_BUCKET}' created`)
      bucketVerified = true
    } else {
      throw err
    }
  }
}

/**
 * Upload a file to MinIO and return the public URL
 * @param localPath - Path to the local file
 * @param objectKey - Key/path in the bucket (e.g., "audio/2026/02/uuid.webm")
 * @returns MinIO URL for the uploaded file
 */
export async function uploadToMinio(localPath: string, objectKey: string): Promise<string> {
  await ensureBucket()
  
  const s3 = getS3Client()
  const fileBuffer = fs.readFileSync(localPath)
  const contentType = getContentType(localPath)

  console.log(`[MinIO] Uploading ${localPath} to ${MINIO_BUCKET}/${objectKey}...`)

  await s3.send(new PutObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: objectKey,
    Body: fileBuffer,
    ContentType: contentType,
  }))

  const url = `${MINIO_ENDPOINT}/${MINIO_BUCKET}/${objectKey}`
  console.log(`[MinIO] Upload complete: ${url}`)
  return url
}

/**
 * Delete a file from MinIO by URL
 * @param url - The MinIO URL to delete
 */
export async function deleteFromMinio(url: string): Promise<void> {
  const prefix = `${MINIO_ENDPOINT}/${MINIO_BUCKET}/`
  if (!url.startsWith(prefix)) {
    console.warn(`[MinIO] URL does not match expected pattern: ${url}`)
    return
  }

  const s3 = getS3Client()
  const key = url.slice(prefix.length)
  console.log(`[MinIO] Deleting ${MINIO_BUCKET}/${key}...`)

  await s3.send(new DeleteObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
  }))

  console.log(`[MinIO] Deleted: ${key}`)
}

/**
 * Clean up a local temporary file
 * @param localPath - Path to delete
 */
export function cleanupTempFile(localPath: string): void {
  try {
    if (fs.existsSync(localPath)) {
      fs.unlinkSync(localPath)
      console.log(`[MinIO] Cleaned up temp file: ${localPath}`)
    }
  } catch (err: any) {
    console.warn(`[MinIO] Failed to cleanup temp file ${localPath}:`, err.message)
  }
}

function getContentType(filePath: string): string {
  const ext = filePath.toLowerCase().split('.').pop() || ''
  const types: Record<string, string> = {
    'webm': 'audio/webm',
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'm4a': 'audio/mp4',
    'ogg': 'audio/ogg',
    'mp4': 'video/mp4',
    'flac': 'audio/flac',
    'aac': 'audio/aac',
  }
  return types[ext] || 'application/octet-stream'
}
