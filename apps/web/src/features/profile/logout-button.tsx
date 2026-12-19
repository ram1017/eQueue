"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { logout } from "@/lib/api/browser";
import { ApiRequestError } from "@/lib/api/errors";
import { authErrorMessage } from "@/lib/auth/messages";

/**
 * Ends this browser's session (`POST /auth/logout`: the API deletes the session row and clears the cookie), then
 * goes to the login screen. A 401 means the session had already ended, which is the outcome we want anyway.
 */
export function LogoutButton() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function signOut() {
    setLeaving(true);
    setFailure(null);
    try {
      await logout();
    } catch (error) {
      if (!(error instanceof ApiRequestError && error.status === 401)) {
        setFailure(authErrorMessage(error));
        setLeaving(false);
        return;
      }
    }
    // `replace`, so Back does not return to a signed-in page; `refresh` drops the cached signed-in screens.
    router.replace("/login");
    router.refresh();
  }

  return (
    <div>
      <Button type="button" variant="danger" wide loading={leaving} onClick={signOut}>
        <Icon name="logout" className="size-5" />
        Log out
      </Button>
      {failure && (
        <p role="alert" className="mt-2 text-center text-sm text-alert">
          {failure}
        </p>
      )}
    </div>
  );
}
