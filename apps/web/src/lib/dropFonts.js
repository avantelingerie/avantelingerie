export const DROP_FONTS = [
  {
    id: 'serif-classic',
    label: 'Serifada clássica (Playfair + Cormorant)',
    body: "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
    heading: "'Playfair Display', Georgia, 'Times New Roman', serif",
    google: 'Cormorant+Garamond:wght@400;600;700&family=Playfair+Display:wght@500;600;700',
  },
  {
    id: 'sans-modern',
    label: 'Sem serifa moderna (Inter)',
    body: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    heading: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    google: 'Inter:wght@400;500;600;700;800',
  },
  {
    id: 'display',
    label: 'Display (Playfair + Poppins)',
    body: "'Poppins', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Playfair Display', Georgia, serif",
    google: 'Poppins:wght@400;500;600;700;800&family=Playfair+Display:wght@500;600;700',
  },
  {
    id: 'boutique-paris',
    label: 'Boutique Parisiense (Cinzel + Lato)',
    body: "'Lato', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Cinzel', Georgia, serif",
    google: 'Cinzel:wght@500;600;700&family=Lato:wght@400;700;900',
  },
  {
    id: 'romantic-editorial',
    label: 'Romântica Editorial (Lora + Nunito)',
    body: "'Nunito', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Lora', Georgia, serif",
    google: 'Lora:wght@500;600;700&family=Nunito:wght@400;600;700;800',
  },
  {
    id: 'elegant-modern',
    label: 'Elegância Moderna (Montserrat + Open Sans)',
    body: "'Open Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Montserrat', system-ui, sans-serif",
    google: 'Montserrat:wght@500;600;700&family=Open+Sans:wght@400;600;700;800',
  },
  {
    id: 'delicate-soft',
    label: 'Delicada & Jovem (Quicksand + DM Sans)',
    body: "'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Quicksand', system-ui, sans-serif",
    google: 'Quicksand:wght@500;600;700&family=DM+Sans:wght@400;500;700;800',
  },
  {
    id: 'haute-couture',
    label: 'Alta Costura (Bodoni Moda + Plus Jakarta)',
    body: "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    heading: "'Bodoni Moda', Georgia, serif",
    google: 'Bodoni+Moda:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800',
  },
];

export function getDropFont(id) {
  return DROP_FONTS.find((f) => f.id === id) || DROP_FONTS[1];
}
