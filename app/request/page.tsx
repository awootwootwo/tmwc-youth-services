import { catalog } from "../catalog";
import { Guest } from "../client";
export default async function RequestPage() {
  const list = await catalog();
  return (
    <main className="wrap narrow">
      <small>Community care</small>
      <h1>Request a service</h1>
      {list?.length ? (
        <Guest list={list} />
      ) : (
        <p>Requests are currently unavailable. Please check back later.</p>
      )}
    </main>
  );
}
