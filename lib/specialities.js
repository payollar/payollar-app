import {
  Disc,
  Music,
  Users,
  Eye,
  Baby,
  Brain,
  Flower2,
  Target,
  Milestone,
  Microscope,
  Radio,
  Thermometer,
  Activity,
  CircleDot,
} from "lucide-react";

export const SPECIALTIES = [
  {
    name: "Musician",
    image: "/content.jpeg",
  },
  {
    name: "Influencers",
    image:"/banner2.png",
  },
  {
    name: "Disc Jockey",
    image: "/dj.jpeg",
  },
  {
    name: "Radio & Podcast Host",
    image:"/radio.jpeg" ,
  },
  {
    name: "Voice over artist ",
    image: "/voice.jpeg",
  },
  {
    name: "Content creators",
    image: "/banner2.jpeg",
  },
  {
    name: "Bloggers",
    image: "/bloggers.jpg",
  },
  {
    name: "Producer",
    image: "/producer.jpeg",
  },
  {
    name: "Mc & Hosts",
    image:  "/host.jpeg",
  },
  {
    name: "Models",
    image: "/models.png",
  },
  {
    name: "Dancers",
    image: "/dancers.png",
  },
  // {
  //   name: "Ophthalmology",
  //   icon: <Eye className="h-5 w-5" />,
  // },
  // {
  //   name: "Orthopedics",
  //   icon: <Disc className="h-5 w-5" />,
  // },
  // {
  //   name: "Pediatrics",
  //   icon: <Baby className="h-5 w-5" />,
  // },
  // {
  //   name: "Psychiatry",
  //   icon: <Brain className="h-5 w-5" />,
  // },
  // {
  //   name: "Pulmonology",
  //   icon: <Activity className="h-5 w-5" />,
  // },
  // {
  //   name: "Radiology",
  //   icon: <CircleDot className="h-5 w-5" />,
  // },
  // {
  //   name: "Urology",
  //   icon: <Milestone className="h-5 w-5" />,
  // },
  // {
  //   name: "Other",
  //   icon: <Microscope className="h-5 w-5" />,
  // },
];

/** Match URL segment (encoded name) to a specialty row for imagery and labels. */
export function getSpecialtyBySlug(slug) {
  const decoded = decodeURIComponent(String(slug).replace(/\+/g, " "))
    .trim()
    .toLowerCase();
  return (
    SPECIALTIES.find((s) => s.name.trim().toLowerCase() === decoded) ?? null
  );
}

/**
 * Singular, trimmed display label for a talent's specialty,
 * e.g. "Influencers" -> "Influencer", "Content creators" -> "Content creator".
 * Already-singular values ("Photographer") pass through unchanged.
 */
export function singularSpecialtyLabel(value) {
  const label = String(value || "").trim();
  if (!label) return "";
  const words = label.split(/\s+/);
  const last = words[words.length - 1];
  const lower = last.toLowerCase();
  const isPlural =
    lower.length > 3 &&
    lower.endsWith("s") &&
    !lower.endsWith("ss") &&
    !lower.endsWith("us") &&
    !lower.endsWith("is");
  if (isPlural) words[words.length - 1] = last.slice(0, -1);
  return words.join(" ");
}
