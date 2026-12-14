import { BlueBadge } from "./blue";

/**
 * OTPChannelBadge Component
 *
 * Badge saluran penerimaan OTP: WhatsApp = hijau, WhatsApp Business = tosca, SMS = biru.
 */
export default function OTPChannelBadge({ via }: { via: string }) {
  const upperVia = via?.toUpperCase();
  if (upperVia === "WA4B") return <BlueBadge color="tosca">WhatsApp Business</BlueBadge>;
  if (upperVia === "WA") return <BlueBadge color="green">WhatsApp</BlueBadge>;
  return <BlueBadge color="blue">SMS</BlueBadge>;
}
