import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ExploreSheet from "../../Results/Map/ExploreSheet/ExploreSheet";
import { usesSheet } from "../explore-sheet";

describe("panel de mobile de (explore)", () => {
  it("va en el panel sólo en mobile y desde la primera búsqueda que llega", () => {
    expect(usesSheet(true, 1)).toBe(true);
    expect(usesSheet(true, 0)).toBe(false);
    expect(usesSheet(false, 3)).toBe(false);
  });

  it("en el HTML del servidor el contenido va tal cual, sin el Drawer (el CSS lo dibuja como panel hasta hidratar)", () => {
    const html = renderToStaticMarkup(createElement(ExploreSheet, { title: "Inicio" } as ComponentProps<typeof ExploreSheet>, createElement("ul", { id: "list" })));
    expect(html).toBe('<ul id="list"></ul>');
  });
});
