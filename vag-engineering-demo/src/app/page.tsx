"use client";

import Loader from "@/components/Loader";
import CinematicHero from "@/components/CinematicHero";
import Engineering from "@/components/Engineering";
import Services from "@/components/Services";
import Builds from "@/components/Builds";
import CTA from "@/components/CTA";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <>
      <Loader />
      <main className="relative bg-bg">
        <CinematicHero />
        <Engineering />
        <Services />
        <Builds />
        <CTA />
        <Footer />
      </main>
    </>
  );
}
