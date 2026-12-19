import { catalog } from "../catalog";
export default async function Services() {
  const list = await catalog();
  return (
    <main className="wrap">
      <small>TMWC Youth</small>
      <h1>Services</h1>
      {list?.length ? (
        list.map((s) => (
          <article key={s.id}>
            <h2>{s.title}</h2>
            <p>{s.description}</p>
            <a className="btn" href={"/request?service=" + s.id}>
              Request this service ↗
            </a>
          </article>
        ))
      ) : (
        <p>
          {list
            ? "No services are open right now."
            : "Services could not load. Please refresh."}
        </p>
      )}
    </main>
  );
}
