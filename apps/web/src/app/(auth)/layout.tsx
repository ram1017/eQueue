// Login and verify: brand panel + form. Stacked on mobile; from lg the brand panel
// fills the left half edge to edge and the form sits centred in the right half.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative grid flex-1 overflow-hidden lg:min-h-dvh lg:grid-cols-2">
      {/* ambient glow behind the form side */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-mint/10 blur-3xl lg:left-3/4"
      />

      <section
        className="relative isolate flex flex-col justify-between overflow-hidden px-6 pb-8 pt-10
          lg:border-r lg:border-line lg:bg-panel lg:px-14 lg:py-12 xl:px-20 xl:py-16"
      >
        <div
          aria-hidden
          className="absolute -right-24 -bottom-24 -z-10 size-80 animate-float rounded-full bg-gradient-to-br from-lime/40 via-mint/25 to-transparent blur-2xl motion-reduce:animate-none max-lg:-top-20 max-lg:bottom-auto max-lg:size-56 xl:size-[32rem]"
        />
        <div
          aria-hidden
          className="absolute -top-32 -left-32 -z-10 hidden size-96 rounded-full bg-mint/10 blur-3xl lg:block"
        />
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-lime font-display text-xl font-bold text-ink shadow-[0_0_30px] shadow-lime/40">
            Q
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">eQueue</span>
        </div>

        <div className="mt-8 animate-fade-up motion-reduce:animate-none lg:mt-0">
          <h1 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl lg:text-6xl xl:text-7xl">
            Skip the line.
            <br />
            <em className="bg-gradient-to-r from-lime to-mint bg-clip-text not-italic text-transparent">
              Keep the moment.
            </em>
          </h1>
          <p className="mt-4 max-w-sm text-muted lg:text-lg xl:text-xl">
            Join queues from anywhere and arrive just in time.
          </p>
        </div>

        <ul className="mt-10 hidden gap-3 text-sm text-muted lg:flex">
          {["Live position", "Fair wait times", "No passwords"].map((t) => (
            <li key={t} className="rounded-full border border-line bg-forest/60 px-3 py-1.5">
              {t}
            </li>
          ))}
        </ul>
      </section>

      <main className="relative flex flex-col justify-center px-6 pb-10 lg:px-12 lg:pb-0 xl:px-20">
        <div
          className="mx-auto w-full max-w-md animate-fade-up rounded-[1.75rem] border border-line bg-forest/80 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl
            [animation-delay:120ms] motion-reduce:animate-none sm:p-8 xl:max-w-lg xl:p-10"
        >
          {children}
        </div>
      </main>
    </div>
  );
}
