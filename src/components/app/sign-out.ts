"use client";

import { signOut } from "@/app/(auth)/actions";
import { forgetPushOnThisDevice } from "@/lib/push/client";

/** Signs out after stopping this device's notifications, so the next person on it doesn't get yours. */
export async function signOutHere() {
  await forgetPushOnThisDevice();
  await signOut();
}
