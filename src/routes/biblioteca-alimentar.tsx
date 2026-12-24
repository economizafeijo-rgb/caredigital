import { createFileRoute } from "@tanstack/react-router";
import { FoodLibrary } from "@/components/vigia/FoodLibrary";

export const Route = createFileRoute("/biblioteca-alimentar")({ component: FoodLibrary });
