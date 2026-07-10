import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "project";
}

function randomNonce(len = 4) {
  return Array.from(crypto.getRandomValues(new Uint8Array(len)))
    .map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36])
    .join("");
}

async function sha256(input: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const {
      name, description,
      slug: requestedSlug,
      source,
      config,
    } = body ?? {};

    if (!name || typeof name !== "string" || name.length < 2) {
      return new Response(JSON.stringify({ error: "Project name is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Prefer the slug the user chose (already validated as available client-side).
    // Fall back to slugified name + random nonce, and retry on race-conditions.
    const base = slugify(typeof requestedSlug === "string" && requestedSlug ? requestedSlug : name);
    let slug = base;
    {
      const { data: existing } = await supabase
        .from("projects").select("id").eq("project_id_slug", slug).maybeSingle();
      if (existing) slug = `${base}-${randomNonce(4)}`;
    }
    for (let i = 0; i < 4; i++) {
      const { data: existing } = await supabase
        .from("projects").select("id").eq("project_id_slug", slug).maybeSingle();
      if (!existing) break;
      slug = `${base}-${randomNonce(4)}`;
    }

    // Generate secret (returned once)
    const secret = `nbk_${randomNonce(8)}${randomNonce(8)}${randomNonce(8)}`;
    const secretHash = await sha256(secret);

    const { data: project, error: pErr } = await supabase
      .from("projects")
      .insert({
        user_id: user.id,
        name,
        description: description ?? null,
        project_id_slug: slug,
        secret_key_hash: secretHash,
        source_type: source?.type ?? "upload",
        source_url: source?.repoUrl ?? null,
      })
      .select("*").single();
    if (pErr) throw pErr;

    await supabase.from("project_configs").insert({
      project_id: project.id,
      user_id: user.id,
      database_url: config?.databaseUrl ?? null,
      storage_bucket: config?.storageBucket ?? null,
      auth_providers: config?.authProviders ?? [],
      env_vars: config?.envVars ?? {},
    });

    await supabase.from("project_sources").insert({
      project_id: project.id,
      user_id: user.id,
      source_type: source?.type ?? "upload",
      repo_url: source?.repoUrl ?? null,
      branch: source?.branch ?? null,
      pat_encrypted: source?.pat ? btoa(source.pat) : null, // simple at-rest obfuscation
      clone_depth: source?.cloneDepth ?? 1,
      upload_file_path: source?.uploadFilePath ?? null,
      build_command: source?.buildCommand ?? null,
      environment: source?.environment ?? "development",
      always_pull: !!source?.alwaysPull,
      scan_result: source?.scanResult ?? null,
    });

    const baseEndpoint = `/v1/projects/${slug}`;
    return new Response(JSON.stringify({
      project, slug, secret, baseEndpoint,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown";
    console.error("create-project error", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
