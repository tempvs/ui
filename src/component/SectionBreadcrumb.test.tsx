import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import SectionBreadcrumb from "./SectionBreadcrumb";

test("anchors a switcher menu to its caret on the first open", () => {
  render(
    <MemoryRouter>
      <SectionBreadcrumb
        items={[
          {
            label: "Collection",
            switcher: {
              id: "collection-switcher",
              label: "Switch collection",
              items: [
                { key: "one", label: "First collection", to: "/stash/one" },
              ],
            },
          },
        ]}
      />
    </MemoryRouter>,
  );

  const toggle = screen.getByRole("button", { name: "Switch collection" });
  fireEvent.click(toggle, { detail: 0 });

  const menu = screen.getByRole("group", { name: "Switch collection" });
  expect(menu).toHaveClass("dropdown-menu", "dropdown-menu-end", "show");
  expect(menu).not.toHaveAttribute("x-placement");
  expect(menu).not.toHaveStyle({ position: "fixed" });
  const firstCollection = screen.getByRole("link", { name: "First collection" });
  expect(firstCollection).toHaveFocus();

  fireEvent.keyDown(firstCollection, { key: "Escape" });
  expect(menu).not.toBeInTheDocument();
  expect(toggle).toHaveFocus();
});

test("omits a switcher when the current collection is the only choice", () => {
  render(
    <MemoryRouter>
      <SectionBreadcrumb items={[{
        label: "My only collection",
        switcher: {
          id: "collection-switcher",
          label: "Switch collection",
          items: [{ label: "My only collection", to: "/stash/one", active: true }],
        },
      }]} />
    </MemoryRouter>,
  );

  expect(screen.getByText("My only collection")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Switch collection" })).not.toBeInTheDocument();
});
