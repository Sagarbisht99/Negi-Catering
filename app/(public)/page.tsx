import type { Metadata } from "next";
import { listPublishedBlogs } from "@/app/actions/blogs";
import { listPublishedGallery } from "@/app/actions/gallery";
import { listPublishedServices } from "@/app/actions/services";
import BlogSection from "@/components/BlogSection";
import CollaborationSection from "@/components/CollaborationSection";
import Faq from "@/components/Faq";
import HomeGalleryPreview from "@/components/HomeGalleryPreview";
import Hero from "@/components/Hero";
import HomeCta from "@/components/HomeCta";
import HowItWorks from "@/components/HowItWorks";
import JsonLd from "@/components/JsonLd";
import MenuHighlight from "@/components/MenuHighlight";
import Occasions from "@/components/Occasions";
import OurStory from "@/components/OurStory";
import StatsBanner from "@/components/StatsBanner";
import Testimonials from "@/components/Testimonials";
import WhyChooseUs from "@/components/WhyChooseUs";
import { site } from "@/data/site";
import {
  buildPageMetadata,
  breadcrumbJsonLd,
  faqPageJsonLd,
  menuItemListJsonLd,
  webPageJsonLd,
} from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildPageMetadata({
  title: site.seo.title,
  description: site.seo.description,
  keywords: site.seo.keywords,
  path: "/",
  image: site.brand.ogImage,
});

export default async function Home() {
  const [services, blogs, gallery] = await Promise.all([
    listPublishedServices(10),
    listPublishedBlogs(4),
    listPublishedGallery(4),
  ]);

  return (
    <>
      <JsonLd
        data={[
          webPageJsonLd({
            path: "/",
            name: site.seo.title,
            description: site.seo.description,
          }),
          breadcrumbJsonLd([{ name: "Home", path: "/" }]),
          menuItemListJsonLd(),
          faqPageJsonLd(),
        ]}
      />
      <Hero />
      <Occasions initialServices={services} />
      <HomeGalleryPreview images={gallery} />
      <StatsBanner />
      <WhyChooseUs />
      <MenuHighlight />
      <HowItWorks />
      <OurStory />
      <BlogSection blogs={blogs} />
      <Testimonials />
      <CollaborationSection />
      <HomeCta />
      <Faq />
    </>
  );
}
