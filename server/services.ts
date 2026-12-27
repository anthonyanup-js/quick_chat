import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";

export function required(key: string) {
  const value = process.env[key];
  if (!value) throw Error("Missing " + key);
  return value;
}
export const local = process.env.LOCAL_SERVICES === "true";
if (local && process.env.NODE_ENV === "production")
  throw Error("Disable LOCAL_SERVICES in production");
const Bucket = local ? "" : required("S3_BUCKET");
const from = local ? "" : required("SES_FROM");
const region = local ? "us-east-1" : required("AWS_REGION");
const s3 = new S3Client({ region });
const ses = new SESv2Client({ region });
export async function sendCode(email: string, code: string) {
  if (local) {
    console.log("Quick Chat verification for " + email + " " + code);
    return;
  }
  await ses.send(
    new SendEmailCommand({
      FromEmailAddress: from,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Data: "Verify your Quick Chat email" },
          Body: {
            Text: {
              Data:
                "Your verification code is " +
                code +
                ". It expires in 10 minutes. If you did not sign up, ignore this email.",
            },
          },
        },
      },
    }),
  );
}

export async function upload(data: Buffer, mime: string) {
  const Key = randomUUID();
  if (local) {
    await mkdir(".local/media", { recursive: true });
    await writeFile(".local/media/" + Key, data);
  } else
    await s3.send(
      new PutObjectCommand({ Bucket, Key, Body: data, ContentType: mime }),
    );
  return Key;
}
export async function remove(Key: string) {
  if (local) return unlink(".local/media/" + Key);
  await s3.send(new DeleteObjectCommand({ Bucket, Key }));
}
export async function download(Key: string) {
  if (local) {
    const { stat } = await import("node:fs/promises");
    const path = ".local/media/" + Key;
    return { length: (await stat(path)).size, stream: createReadStream(path) };
  }
  const obj = await s3.send(new GetObjectCommand({ Bucket, Key }));
  return { stream: obj.Body as Readable, length: obj.ContentLength };
}
