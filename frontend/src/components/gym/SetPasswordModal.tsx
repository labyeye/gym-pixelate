import { useEffect, useState } from "react";
import { Modal, Btn, TextInput } from "@/components/gym/kit";
import PasswordChecklist from "@/components/PasswordChecklist";
import { PASSWORD_RULES } from "@/lib/passwordRules";

/** Admin types a password for a staff member / gym member. `optional` = blank is allowed (server makes one). */
export default function SetPasswordModal({
  open,
  title,
  subtitle,
  optional,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  optional?: boolean;
  onClose: () => void;
  onSave: (password: string) => Promise<void>;
}) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setPw("");
  }, [open]);
  const valid = pw ? PASSWORD_RULES.every((r) => r.test(pw)) : !!optional;
  return (
    <Modal
      open={open}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <Btn light onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            busy={busy}
            disabled={!valid}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(pw);
              } finally {
                setBusy(false);
              }
            }}
          >
            {pw || !optional ? "Set password" : "Auto-generate"}
          </Btn>
        </>
      }
    >
      <TextInput
        label="New password"
        type="text"
        autoComplete="off"
        hint={optional ? "Leave blank to auto-generate" : undefined}
        value={pw}
        onChange={(e: any) => setPw(e.target.value)}
      />
      {pw && <PasswordChecklist password={pw} />}
    </Modal>
  );
}
