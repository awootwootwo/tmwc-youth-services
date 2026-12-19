"use client";
import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Profile, Service, ServiceRequest } from "@/lib/supabase/types";
import { statuses } from "./statuses";
const db = typeof window === "undefined" ? null : createSupabaseBrowserClient();
type Submit = FormEvent<HTMLFormElement>;
type Data = {
  profile: Profile;
  people: Profile[];
  services: Service[];
  requests: ServiceRequest[];
};
async function api(path: string, body?: object) {
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data?.error || "Please sign in with a team account.");
  return data;
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
export function Header() {
  const [user, setUser] = useState<Profile | null>();
  useEffect(() => {
    if (!db) return;
    let current = 0;
    const sub = db.auth.onAuthStateChange((event, session) => {
      const n = ++current;
      if (!session) {
        setUser(null);
        if (event === "SIGNED_OUT" && location.pathname === "/dashboard")
          location.replace("/");
        return;
      }
      setTimeout(() => {
        api("profile")
          .then((p) => {
            if (n === current) setUser(p);
          })
          .catch(() => {
            if (n === current) setUser(null);
          });
      }, 0);
    });
    return () => {
      current++;
      sub.data.subscription.unsubscribe();
    };
  }, []);
  return (
    <header>
      <a className="brand" href="/">
        <Image src="/images/tmwc-logo.jpg" alt="" width={42} height={42} />
        TMWC Youth
      </a>
      <nav>
        <a href="/">Home</a>
        <a href="/services">Services</a>
        <a href="/request">Request Service</a>
      </nav>
      <aside>
        {user ? (
          <>
            <a href="/dashboard">{user.role === "admin" ? "Admin" : "Staff"}</a>
            <span>{user.display_name || user.email}</span>
            <button
              className="logout"
              onClick={async () => {
                const result = await db?.auth.signOut({ scope: "local" });
                if (result?.error) alert("Logout failed. Try again.");
                else location.replace("/");
              }}
            >
              Logout
            </button>
          </>
        ) : user === null || !process.env.NEXT_PUBLIC_SUPABASE_URL ? (
          <a className="btn" href="/login">
            Sign In
          </a>
        ) : null}
      </aside>
    </header>
  );
}
export function Guest({ list }: { list: Pick<Service, "id" | "title">[] }) {
  const [state, set] = useState("");
  async function send(e: Submit) {
    e.preventDefault();
    set("Sending...");
    try {
      await api("request", Object.fromEntries(new FormData(e.currentTarget)));
      set("sent");
    } catch (err) {
      set(message(err));
    }
  }
  if (state === "sent")
    return (
      <article role="status">
        <h2>Request received</h2>
        <p>Our team will contact you to discuss timing and availability.</p>
        <a href="/">Return home</a>
      </article>
    );
  return (
      <form method="post" onSubmit={send}>
      <p>We’ll contact you to confirm availability. A budget is optional.</p>
      <label>
        Service
        <select
          name="service"
          required
          defaultValue={
            typeof window === "undefined"
              ? undefined
              : new URLSearchParams(location.search).get("service") || undefined
          }
        >
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Your name
        <input name="name" maxLength={120} required />
      </label>
      <label>
        Email or phone number
        <input name="contact" maxLength={180} required />
      </label>
      <label>
        How can we help?
        <textarea name="notes" maxLength={800} required rows={4} />
      </label>
      <label>
        Preferred date or time (optional)
        <input name="time" maxLength={180} />
      </label>
      <label>
        Budget (optional)
        <input name="budget" maxLength={120} />
      </label>
      <input hidden name="website" autoComplete="off" aria-label="Website" />
      <label>
        <input type="checkbox" name="consent" required /> I agree that TMWC
        Youth can store these details and contact me about this request.
      </label>
      <button disabled={state === "Sending..."}>Send request</button>
      <output>{state}</output>
    </form>
  );
}
export function Login() {
  const [state, set] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  async function login(e: Submit) {
    e.preventDefault();
    set("Signing in...");
    const data = new FormData(e.currentTarget);
    try {
      const result = await db?.auth.signInWithPassword({
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      if (!result || result.error)
        throw new Error("Check your email and password.");
      await api("profile");
      location.replace("/dashboard");
    } catch (err) {
      set(message(err));
    }
  }
  return (
    <main className="wrap narrow">
      <small>Staff and admins</small>
      <h1>Team sign in</h1>
      <form method="post" onSubmit={login}>
        <label>
          Email
          <input required name="email" type="email" />
        </label>
        <label>
          Password
          <input required name="password" type="password" />
        </label>
        <button disabled={!ready || state === "Signing in..."}>Sign in</button>
        <output>{state}</output>
      </form>
    </main>
  );
}
export function Team() {
  const [data, set] = useState<Data>();
  const [state, status] = useState("");
  const [tab, choose] = useState("Requests");
  const [busy, lock] = useState(false);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      try {
        if (!(await db?.auth.getSession())?.data.session) {
          location.replace("/login");
          return;
        }
        const next = await api("team");
        if (alive) set(next);
      } catch (e) {
        if (alive) {
          set(undefined);
          status(message(e));
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      alive = false;
      clearInterval(timer);
    };
  }, []);
  async function save(body: object, form?: HTMLFormElement) {
    lock(true);
    status("Saving...");
    try {
      await api("team", body);
      form?.reset();
      set(await api("team"));
      status("Saved.");
    } catch (e) {
      status(message(e));
    } finally {
      lock(false);
    }
  }
  if (!data)
    return (
      <main className="wrap">
        {state || "Loading inbox..."} {state && <a href="/login">Sign in</a>}
      </main>
    );
  const admin = data.profile.role === "admin";
  const staff = data.people.filter((p) => p.role === "staff");
  function service(s?: Service) {
    return (
      <form
        key={s?.id || "new"}
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          const values = new FormData(f);
          void save(
            {
              ...Object.fromEntries(values),
              active: values.has("active"),
              action: "service",
              id: s?.id,
            },
            s ? undefined : f,
          );
        }}
      >
        <h2>{s ? "Edit service" : "New service"}</h2>
        <label>
          Title
          <input
            required
            name="title"
            maxLength={120}
            defaultValue={s?.title}
          />
        </label>
        <label>
          Description
          <textarea
            required
            name="description"
            maxLength={800}
            defaultValue={s?.description}
          />
        </label>
        <label>
          <input type="checkbox" name="active" defaultChecked={s?.active} />{" "}
          Published
        </label>
        <button>Save service</button>
        {s && (
          <button
            className="logout"
            type="button"
            onClick={() =>
              confirm("Remove this service?") &&
              save({ action: "remove", id: s.id })
            }
          >
            Remove
          </button>
        )}
      </form>
    );
  }
  return (
    <main className="wrap">
      <small>{admin ? "Admin" : "Staff"} dashboard</small>
      <h1>{tab}</h1>
      {tab === "Requests" && (
        <button disabled={busy} onClick={() => window.location.reload()}>
          Refresh inbox
        </button>
      )}
      <p role="status">
        {data.requests.filter((r) => r.status === "pending").length} new
        requests · {data.requests.length} total
      </p>
      {admin && (
        <nav>
          {["Requests", "Services", "Staff"].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                choose(t);
                status("");
              }}
            >
              {t}
            </button>
          ))}
        </nav>
      )}
      <output className="team-feedback">{state}</output>
      <fieldset disabled={busy}>
        {tab === "Requests" &&
          (!data.requests.length ? (
            <p>No requests yet.</p>
          ) : (
            data.requests.map((r) => (
              <article key={r.id}>
                <small>
                  {data.services.find((s) => s.id === r.service_id)?.title} ·{" "}
                  {new Date(r.created_at).toLocaleString()}
                </small>
                <h2>{r.guest_name}</h2>
                <strong>{r.guest_contact}</strong>
                <p>{r.notes}</p>
                <p>
                  When:{" "}
                  {[r.preferred_date, r.preferred_time]
                    .filter(Boolean)
                    .join(" ") || "Flexible"}{" "}
                  · Budget: {r.budget || "Unspecified"}
                </p>
                <div className="split">
                  <label>
                    Status
                    <select
                      value={r.status}
                      onChange={(e) =>
                        save({
                          action: "status",
                          id: r.id,
                          status: e.target.value,
                        })
                      }
                    >
                      {r.status === "in_progress" && (
                        <option value="in_progress">In progress</option>
                      )}
                      {Object.entries(statuses).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  {admin && (
                    <label>
                      Assigned staff
                      <select
                        value={r.assigned_staff_id || ""}
                        onChange={(e) =>
                          save({
                            action: "assign",
                            id: r.id,
                            staff: e.target.value,
                          })
                        }
                      >
                        <option value="">Unassigned</option>
                        {staff.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.display_name || p.email}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </article>
            ))
          ))}
        {admin && tab === "Services" && (
          <>
            {service()}
            {data.services.map(service)}
          </>
        )}
        {admin && tab === "Staff" && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  {
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                    action: "staff",
                  },
                  e.currentTarget,
                );
              }}
            >
              <h2>Add staff</h2>
              <label>
                Name
                <input required name="name" maxLength={120} />
              </label>
              <label>
                Email
                <input type="email" required name="email" />
              </label>
              <label>
                Password (12+ characters)
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  name="password"
                  minLength={12}
                />
              </label>
              <button>Create account</button>
            </form>
            {staff.map((p) => (
              <article key={p.id}>
                {p.display_name} · {p.email}{" "}
                <button
                  className="logout"
                  onClick={() =>
                    confirm(
                      `Revoke access for ${p.email} and unassign their requests? Their login will remain registered.`,
                    ) && save({ action: "revoke", id: p.id })
                  }
                >
                  Revoke access
                </button>
              </article>
            ))}
          </>
        )}
      </fieldset>
    </main>
  );
}
