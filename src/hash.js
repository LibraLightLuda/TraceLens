export const modelHash =
  "982222b91a85102fc7fadfce488c182afd9556f7166343f51606670724b951e6";
export async function digest(input) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", input)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
