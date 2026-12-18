/** What a person's QR holds: the public profile link, nothing else (no phone, no email). */
export function personQrUrl(userId: string): string {
  return `https://stryt.in/u/${userId}`;
}
