export function bucketError(n: string) {
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(n) || n.includes(".."))
    return "Use 3–63 lowercase letters, numbers, periods or hyphens. Start and end with a letter or number. Avoid adjacent periods.";
  if (
    /^\d+(\.\d+){3}$/.test(n) ||
    /^(xn--|sthree-|amzn-s3-demo-)|(-s3alias|--ol-s3|\.mrap|--x-s3|--table-s3|-an)$/.test(
      n,
    )
  )
    return "This name is reserved. Choose another name.";
  return "";
}
export const objectPhrase = (versions: boolean) =>
  versions ? "permanently delete" : "delete";
export function relativePrefixes(prefix: string) {
  let path = "";
  return prefix
    .split("/")
    .slice(0, -1)
    .map((name) => ({ name, key: (path += name + "/") }));
}
