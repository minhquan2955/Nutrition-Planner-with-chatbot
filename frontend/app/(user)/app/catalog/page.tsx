"use client";

import { useEffect } from "react";
import { useWorkspace } from "../../../../lib/workspace-context";
import { Catalog } from "../../../catalog";

export default function CatalogPage() {
  const { catalogQuery, setCatalogQuery } = useWorkspace();

  useEffect(() => {
    return () => setCatalogQuery("");
  }, [setCatalogQuery]);

  return <Catalog initialQuery={catalogQuery} />;
}
