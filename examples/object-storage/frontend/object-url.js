export function objectURL(file, preview = false) {
  const separator = file.key.indexOf("/");
  const id = file.key.slice(0, separator);
  const name = file.key.slice(separator + 1);
  const base = `/api/objects/${encodeURIComponent(id)}`;
  // Access rejects both encoded slashes and encoded percent signs in paths.
  if (name.includes("%") || name === ".") {
    return `${base}?name=${encodeURIComponent(name)}${preview ? "&preview=1" : ""}`;
  }
  return `${base}/${encodeURIComponent(name)}${preview ? "?preview=1" : ""}`;
}
