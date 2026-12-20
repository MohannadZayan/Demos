export default function Footer() {
  return (
    <footer className="relative border-t border-line bg-bg-alt px-6 py-10 sm:px-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 sm:flex-row">
        <span className="font-display text-xl tracking-wide text-ink">VAG ENGINEERING</span>
        <p className="font-mono-tech text-[10px] text-ink-dim">
          © {new Date().getFullYear()} VAG Engineering · Nasr City, Cairo, Egypt
        </p>
        <div className="flex gap-6 font-mono-tech text-[10px] text-ink-dim">
          <a data-cursor-hover href="https://www.facebook.com/VAGEngineerin/" className="transition-colors hover:text-red">
            Facebook
          </a>
          <a data-cursor-hover href="https://wa.me/201283338381" className="transition-colors hover:text-red">
            WhatsApp
          </a>
        </div>
      </div>
    </footer>
  );
}
