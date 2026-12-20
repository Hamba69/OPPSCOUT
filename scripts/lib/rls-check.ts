export interface SecuritySnapshot {
  tables: Array<{ table_name: string; row_security_enabled: boolean }>;
  policies: Array<{ table_name: string; policy_name: string }>;
  storagePolicies: Array<{ policy_name: string; roles: string[] }>;
  buckets: Array<{ id: string; public: boolean; file_size_limit: number | bigint | null; allowed_mime_types: string[] | null }>;
  exposedViews: Array<{ name: string }>;
  exposedDefiners: Array<{ name: string }>;
}

/** OppScout's data API is server-only; browser roles must have no independent data path. */
export function databaseSecurityProblems(snapshot: SecuritySnapshot, requiredTables: string[]): string[] {
  const problems: string[] = [];
  const missing = requiredTables.filter((name) => !snapshot.tables.some((table) => table.table_name === name));
  if (missing.length) problems.push(`missing tables: ${missing.join(", ")}`);
  const disabled = snapshot.tables.filter((table) => !table.row_security_enabled).map((table) => table.table_name);
  if (disabled.length) problems.push(`RLS disabled: ${disabled.join(", ")}`);
  if (snapshot.policies.length) problems.push("public table policies are present");
  // Inherited roles also require review: the app needs no direct storage object policies.
  if (snapshot.storagePolicies.length) problems.push("storage object policies are present");
  const documents = snapshot.buckets.find((bucket) => bucket.id === "profile-documents");
  const mimes = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.oasis.opendocument.text", "image/jpeg", "image/png"];
  if (!documents) problems.push("profile-documents bucket is missing");
  else {
    if (documents.public) problems.push("profile-documents bucket is public");
    if (Number(documents.file_size_limit) !== 5_242_880) problems.push("profile-documents size limit differs from 5 MiB");
    if (!documents.allowed_mime_types || documents.allowed_mime_types.length !== mimes.length || mimes.some((mime) => !documents.allowed_mime_types!.includes(mime))) problems.push("profile-documents MIME restrictions differ from supported file types");
  }
  if (snapshot.exposedViews.length) problems.push(`browser-accessible views: ${snapshot.exposedViews.map((view) => view.name).join(", ")}`);
  if (snapshot.exposedDefiners.length) problems.push(`browser-callable security definers: ${snapshot.exposedDefiners.map((fn) => fn.name).join(", ")}`);
  return problems;
}
