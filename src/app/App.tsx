import { Footer, Hero, TopBar } from "../ui/Frame";
import { delay } from "../ui/motion";
import { HowItWorks } from "./HowItWorks";
import { Reader } from "./Reader";

const SOURCE = "https://github.com/Tasti-io/demo-invoice-reader";

export function App() {
  return (
    <>
      <a
        href="#tool"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the reader
      </a>
      <TopBar name="Invoice reader" source={SOURCE} />
      <main id="top">
        <Hero
          kicker="Invoice reader · a working demo"
          title={
            <>
              Every case price, as a <span className="text-accent-text">price per kilo</span>.
            </>
          }
          lead="Drop in one supplier invoice, a PDF or a photo. In about thirty seconds you get your own lines back with a price per kilogram, litre or each beside every one, in arithmetic you can check against the paper. Anything it cannot price honestly is set aside where you can see it."
        />
        <section
          id="tool"
          aria-label="The reader"
          className="relative z-[1] mx-auto max-w-[1180px] scroll-mt-20 px-3 sm:px-5"
        >
          <div className="card-float fade-up p-4 sm:p-7" style={delay(180)}>
            <Reader />
          </div>
        </section>
        <HowItWorks />
      </main>
      <Footer source={SOURCE} />
    </>
  );
}
