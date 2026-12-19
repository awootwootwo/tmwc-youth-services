export default function Home() {
  return (
    <main>
      <section className="hero">
        <div>
          <small>The Master&apos;s Work Church</small>
          <h1>
            Faith in action.
            <br />
            <em>Gifts in service.</em>
          </h1>
          <p>
            We’re TMWC Youth. We share our God-given gifts to serve our
            neighbors and bring the love of Jesus into everyday life.
          </p>
          <a className="btn" href="/request">
            Request a service &nbsp; ↗
          </a>{" "}
          <a className="more" href="/services">
            Explore services
          </a>
        </div>
      </section>
      <section className="wrap split">
        <div>
          <small>01 &nbsp; / &nbsp; Our mission</small>
          <h2>Serve with what we have.</h2>
          <p>
            We use what God has given us to help others and share the Gospel. We
            welcome requests with or without a budget.
          </p>
        </div>
        <div>
          <small>02 &nbsp; / &nbsp; Our vision</small>
          <h2>Grow through service.</h2>
          <p>
            We want every young person to discover their gifts, take
            responsibility and put their faith to work in our community.
          </p>
        </div>
      </section>
    </main>
  );
}
