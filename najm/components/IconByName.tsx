'use client';
// Icons used by templates and business categories, imported one by one so the page bundle stays small.
import type { LucideIcon } from 'lucide-react';
import { Apple, Baby, BadgePercent, BedDouble, BookMarked, BookOpen, Boxes, Briefcase, Building2, Calculator, CalendarDays, Camera, Car, CarFront, ChefHat, Citrus, ClipboardList, ClipboardPlus, CodeXml, Coffee, Croissant, CupSoda, Diamond, Dumbbell, Factory, Flame, Flower2, Footprints, Gem, GraduationCap, Hammer, HandHeart, HardHat, Heart, HeartPulse, IdCard, Lamp, Landmark, LayoutDashboard, Leaf, Link, Mail, Megaphone, MonitorPlay, Moon, NotebookPen, Package, Palette, PartyPopper, PawPrint, Pill, Pizza, Plane, Presentation, Printer, Receipt, Rocket, Scale, School, Scissors, Shirt, ShoppingBasket, Smartphone, Smile, Sofa, Soup, Sparkles, SprayCan, Stethoscope, Target, Trophy, Truck, User, Users, UtensilsCrossed, Video, Wrench } from 'lucide-react';

const MAP: Record<string, LucideIcon> = { Apple, Baby, BadgePercent, BedDouble, BookMarked, BookOpen, Boxes, Briefcase, Building2, Calculator, CalendarDays, Camera, Car, CarFront, ChefHat, Citrus, ClipboardList, ClipboardPlus, CodeXml, Coffee, Croissant, CupSoda, Diamond, Dumbbell, Factory, Flame, Flower2, Footprints, Gem, GraduationCap, Hammer, HandHeart, HardHat, Heart, HeartPulse, IdCard, Lamp, Landmark, LayoutDashboard, Leaf, Link, Mail, Megaphone, MonitorPlay, Moon, NotebookPen, Package, Palette, PartyPopper, PawPrint, Pill, Pizza, Plane, Presentation, Printer, Receipt, Rocket, Scale, School, Scissors, Shirt, ShoppingBasket, Smartphone, Smile, Sofa, Soup, Sparkles, SprayCan, Stethoscope, Target, Trophy, Truck, User, Users, UtensilsCrossed, Video, Wrench };

export function IconByName({ name, size = 18, strokeWidth = 1.8, className }: { name: string; size?: number; strokeWidth?: number; className?: string }) {
  const I = MAP[name] || Sparkles;
  return <I size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
