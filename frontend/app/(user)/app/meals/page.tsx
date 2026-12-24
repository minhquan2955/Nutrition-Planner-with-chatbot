"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../../lib/workspace-context";
import { MealPlanScreen } from "../../../meal-calendar";

export default function MealsPage() {
  const router = useRouter();
  const { profile, mealRange, setMealRange, setChatDraft } = useWorkspace();

  useEffect(() => {
    return () => setMealRange(undefined);
  }, [setMealRange]);

  return (
    <MealPlanScreen
      initialRange={mealRange}
      targetKcal={profile?.metrics?.targetKcal}
      hasProfile={!!profile}
      editProfile={() => router.push("/app/profile")}
      openChat={draft => {
        setChatDraft(draft);
        router.push("/app/chat");
      }}
    />
  );
}
