export type Sponsor = { name: string; tagline: string; url: string; icon: string };

// One sponsor for now. The icon is their favicon, copied into public/sponsors.
export const sponsors: Sponsor[] = [
  {
    name: "Lunicons",
    tagline: "2,400+ SVG icons for your next project",
    url: "https://lunicons.app/",
    icon: "/sponsors/lunicons.png",
  },
];
