import { useEffect, useState, useRef, type ReactNode } from "react";
import { PublicAnalysis } from "./public";
import "./account.css";
type Info = {
  available: { google: boolean; github: boolean };
  install?: string;
  user: null | { name: string; provider: string; login?: string };
};
type Repo = { id: number; name: string };
export function Account({ brand }: { brand: ReactNode }) {
  const [info, set] = useState<Info>(),
    [repos, list] = useState<Repo[]>([]),
    [ids, select] = useState<number[]>([]),
    [status, note] = useState("Loading…");
  const [source, change] = useState("public"),
    [filter, search] = useState("");
  const request = useRef(0);
  async function refresh(save = false, background = false) {
    const serial = ++request.current;
    if (!background) {
      list([]);
      note("Checking access…");
    }
    try {
      const r = await fetch("/account/session");
      if (!r.ok) throw Error();
      const data: Info = await r.json();
      if (serial !== request.current) return;
      set(data);
      if (!data.user?.login) {
        list([]);
        select([]);
        note(
          location.search ? "Sign-in could not be completed. Try again." : "",
        );
        return;
      }
      const response = await fetch(
        "/account/repositories?source=" + source,
        save
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ids }),
            }
          : {},
      );
      if (!response.ok) throw Error();
      const result = await response.json();
      if (serial !== request.current) return;
      list(result.repos);
      select((previous) =>
        background
          ? previous.filter((id) => result.repos.some((r: Repo) => r.id === id))
          : result.selected,
      );
      note(
        save
          ? "Selection saved for this session."
          : result.repos.length
            ? ""
            : source === "public"
              ? "No public repositories owned by this account. Try a public URL below."
              : "No installed public repositories. Switch to My public repos or configure the app.",
      );
    } catch {
      if (serial !== request.current) return;
      list([]);
      select([]);
      note("Access unavailable. Check your connection and refresh.");
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      void refresh(false, true);
    }, 300000);
    return () => {
      request.current++;
      clearInterval(timer);
    };
  }, [source]);
  return (
    <>
      <header>
        {brand}
        <span className="spacer" />
        <a href="/">Synthetic demo ↗</a>
      </header>
      <main className="account">
        <small>REPORBIS / ACCOUNT</small>
        <h1>{info?.user ? info.user.name : "Sign in to RepOrbis"}</h1>
        {info && !info.user && (
          <section>
            <h2>Choose an account</h2>
            <p>
              Connect GitHub separately to authorize repositories when using
              Google.
            </p>
            {(["google", "github"] as const).map((p) =>
              info.available[p] ? (
                <a className="action" key={p} href={"/auth/" + p}>
                  Continue with {p === "google" ? "Google" : "GitHub"}
                </a>
              ) : (
                <p key={p}>
                  {p === "google" ? "Google" : "GitHub"} setup pending
                </p>
              ),
            )}
          </section>
        )}
        {info?.user && (
          <section>
            <div className="bar">
              <strong>Signed in via {info.user.provider}</strong>
              <button
                onClick={async () => {
                  const r = await fetch("/account/logout", { method: "POST" });
                  if (r.ok) location.replace("/account");
                  else note("Sign out failed. Retry.");
                }}
              >
                Sign out
              </button>
            </div>
            <h2>GitHub repositories</h2>
            {!info.user.login ? (
              info.available.github ? (
                <a className="action" href="/auth/github">
                  Connect GitHub
                </a>
              ) : (
                <p>GitHub setup pending</p>
              )
            ) : (
              <>
                <p>
                  @{info.user.login} · Choose up to 12 public repositories.
                  Selection does not import source.
                </p>
                <div className="tabs">
                  {["public", "installed"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={mode === source}
                      onClick={() => {
                        change(mode);
                        search("");
                      }}
                    >
                      {mode === "public"
                        ? "My public repos"
                        : "GitHub App · optional"}
                    </button>
                  ))}
                </div>
                {source === "public" && (
                  <p>
                    No installation required. Organization repositories can also
                    be added by URL.
                  </p>
                )}
                {source === "installed" && info.install && (
                  <a target="_blank" rel="noreferrer" href={info.install}>
                    Install the GitHub App ↗
                  </a>
                )}
                {repos.length > 4 && (
                  <input
                    type="search"
                    value={filter}
                    placeholder="Filter repositories"
                    aria-label="Filter repositories"
                    onChange={(e) => search(e.target.value)}
                  />
                )}
                {repos
                  .filter((r) =>
                    r.name.toLowerCase().includes(filter.toLowerCase()),
                  )
                  .map((r) => (
                    <label key={r.id}>
                      <input
                        type="checkbox"
                        checked={ids.includes(r.id)}
                        disabled={!ids.includes(r.id) && ids.length >= 12}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...ids, r.id]
                              : ids.filter((i) => i !== r.id),
                          )
                        }
                      />
                      {r.name}
                    </label>
                  ))}
                {repos.length > 0 && (
                  <button className="primary" onClick={() => refresh(true)}>
                    Save selection ({ids.length})
                  </button>
                )}
              </>
            )}
          </section>
        )}
        <p role="status">{status}</p>
        <button onClick={() => refresh()}>Refresh access</button>
        <PublicAnalysis
          selected={repos.filter((r) => ids.includes(r.id)).map((r) => r.name)}
        />
      </main>
    </>
  );
}
