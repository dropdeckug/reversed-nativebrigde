// corsHeaders imported from local CORS constant below

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  const GITHUB_CLIENT_ID = Deno.env.get("GITHUB_OAUTH_CLIENT_ID");
  const GITHUB_CLIENT_SECRET = Deno.env.get("GITHUB_OAUTH_CLIENT_SECRET");

  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
    return new Response(
      JSON.stringify({ error: "GitHub OAuth not configured. Missing GITHUB_OAUTH_CLIENT_ID or GITHUB_OAUTH_CLIENT_SECRET." }),
      { status: 500, headers: { ...CORS, "Content-Type": "application/json" } }
    );
  }

  // Action 1: Generate the authorization URL
  if (action === "authorize") {
    const redirectUri = url.searchParams.get("redirect_uri") || "";
    const returnTo = url.searchParams.get("return_to") || "";
    let stateParam = "";
    if (returnTo) {
      const stateJson = JSON.stringify({ return_to: returnTo });
      // base64url encode
      const b64 = btoa(stateJson).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      stateParam = `&state=${encodeURIComponent(b64)}`;
    }
    const authUrl = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&scope=repo&redirect_uri=${encodeURIComponent(redirectUri)}${stateParam}`;
    return new Response(
      JSON.stringify({ authUrl }),
      { headers: { ...CORS, "Content-Type": "application/json" } }
    );
  }

  // Action 2: Exchange code for access token
  if (action === "exchange" && req.method === "POST") {
    try {
      const { code } = await req.json();
      if (!code) {
        return new Response(
          JSON.stringify({ error: "Missing 'code' parameter" }),
          { status: 400, headers: { ...CORS, "Content-Type": "application/json" } }
        );
      }

      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          client_secret: GITHUB_CLIENT_SECRET,
          code,
        }),
      });

      const tokenData = await tokenRes.json();

      if (tokenData.error) {
        return new Response(
          JSON.stringify({ error: tokenData.error_description || tokenData.error }),
          { status: 400, headers: { ...CORS, "Content-Type": "application/json" } }
        );
      }

      // Fetch user info
      const userRes = await fetch("https://api.github.com/user", {
        headers: { Authorization: `token ${tokenData.access_token}`, Accept: "application/vnd.github.v3+json" },
      });
      const userData = await userRes.json();

      return new Response(
        JSON.stringify({
          access_token: tokenData.access_token,
          token_type: tokenData.token_type,
          scope: tokenData.scope,
          user: {
            login: userData.login,
            avatar_url: userData.avatar_url,
            name: userData.name,
          },
        }),
        { headers: { ...CORS, "Content-Type": "application/json" } }
      );
    } catch (e) {
      return new Response(
        JSON.stringify({ error: "Token exchange failed" }),
        { status: 500, headers: { ...CORS, "Content-Type": "application/json" } }
      );
    }
  }

  return new Response(
    JSON.stringify({ error: "Invalid action. Use ?action=authorize or ?action=exchange" }),
    { status: 400, headers: { ...CORS, "Content-Type": "application/json" } }
  );
});
