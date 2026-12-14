import React from "react";
import { act, fireEvent, render, screen, waitForElementToBeRemoved } from "@testing-library/react";
import { createIntl, IntlProvider } from "react-intl";
import { MemoryRouter } from "react-router-dom";
import messages from "../translations/en.json";
import { PeriodBadge, getPeriodLabel, getPeriodOptionLabel, getPeriodRangeLabel } from "../util/periods";
import LibraryPeriodBreadcrumb from "../library/components/LibraryPeriodBreadcrumb";
import EditablePeriodSelectorField from "./EditablePeriodSelectorField";
import EditableSelectFieldRow from "./EditableSelectFieldRow";
import PeriodMultiSelect from "./PeriodMultiSelect";
import OptionLabelSelect from "./OptionLabelSelect";

test("breadcrumb navigation and its switcher use plain period names", () => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <MemoryRouter>
        <LibraryPeriodBreadcrumb period="INTERWAR" />
      </MemoryRouter>
    </IntlProvider>,
  );
  expect(screen.getByRole("link", { name: "Interwar" })).toHaveAttribute("href", "/library/period/interwar");
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getByRole("link", { name: "Early modern" })).toBeInTheDocument();
  expect(screen.queryByText(/1500|1918|1939/)).not.toBeInTheDocument();
});

test("search filter options and the selected filter omit ranges", () => {
  const onChange = jest.fn();
  render(
    <IntlProvider locale="en" messages={messages}>
      <PeriodMultiSelect selected={["MODERN"]} onChange={onChange} />
    </IntlProvider>,
  );
  const toggle = screen.getByRole("button", { name: "Periods" });
  expect(toggle).toHaveTextContent("Modern / pre-WWI");
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole("checkbox", { name: "Interwar" }));
  expect(onChange).toHaveBeenCalledWith(["MODERN", "INTERWAR"]);
  expect(screen.queryByText(/1700|1914|1918|1939/)).not.toBeInTheDocument();
});

test("creation dropdowns include date guidance but their summary shows the period name", () => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <PeriodMultiSelect includeRanges selected={["INTERWAR"]} onChange={jest.fn()} />
    </IntlProvider>,
  );
  const toggle = screen.getByRole("button", { name: "Periods" });
  expect(toggle).toHaveTextContent(/^Interwar$/);
  fireEvent.click(toggle);
  expect(screen.getByRole("checkbox", { name: "Interwar (1918–1939)" })).toBeChecked();
});

test("an owner's inline select shows the range on focus and can be opened with the keyboard", async () => {
  const intl = createIntl({ locale: "en", messages });
  const onChange = jest.fn();
  const onBlur = jest.fn();
  render(
    <EditableSelectFieldRow
      label="Period"
      editable
      value="INTERWAR"
      valueTooltip={getPeriodRangeLabel(intl, "INTERWAR")}
      options={["WWI", "INTERWAR"].map(period => ({
        value: period,
        label: getPeriodOptionLabel(intl, period),
        readOnlyLabel: getPeriodLabel(intl, period),
      }))}
      onChange={onChange}
      onBlur={onBlur}
    />,
  );
  const select = screen.getByRole("combobox") as HTMLSelectElement;
  expect(select.selectedOptions[0]).toHaveTextContent(/^Interwar$/);
  const selectedPeriod = select.closest<HTMLElement>(".inline-editable-control")!;
  act(() => selectedPeriod.focus());
  expect(await screen.findByRole("tooltip")).toHaveTextContent("1918–1939");
  fireEvent.keyDown(selectedPeriod, { key: "Enter" });
  expect(select).toBeEnabled();
  expect(select).toHaveFocus();
  expect(screen.getByRole("option", { name: "Interwar (1918–1939)" })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: "WWI" } });
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(select.closest(".option-label-select")?.querySelector(".option-label-select-value")).toHaveTextContent(/^Interwar$/);
  fireEvent.blur(select);
  expect(onBlur).toHaveBeenCalledTimes(1);
  expect(select).toBeDisabled();
  if (screen.queryByRole("tooltip")) await waitForElementToBeRemoved(() => screen.queryByRole("tooltip"));
  expect(screen.queryByText(/1914|1918|1939/)).not.toBeInTheDocument();
});

test("a read-only period value shows a tooltip on hover", async () => {
  const intl = createIntl({ locale: "en", messages });
  render(
    <EditableSelectFieldRow
      label="Period"
      editable={false}
      value="INTERWAR"
      readOnlyValue={getPeriodLabel(intl, "INTERWAR")}
      valueTooltip={getPeriodRangeLabel(intl, "INTERWAR")}
      options={[]}
    />,
  );
  const value = screen.getByText("Interwar");
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  fireEvent.mouseOver(value);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(/^1918–1939$/);
  fireEvent.mouseOut(value);
  await waitForElementToBeRemoved(() => screen.queryByRole("tooltip"));
});

test("period badges use the same range guidance", async () => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <PeriodBadge period="OTHER" />
    </IntlProvider>,
  );
  fireEvent.mouseOver(screen.getByText("Other"));
  expect(await screen.findByRole("tooltip")).toHaveTextContent(/^no fixed range$/);
});

test("a creation form immediately displays the plain selected name and submits its period value", () => {
  const intl = createIntl({ locale: "en", messages });
  const { container } = render(
    <form>
      <OptionLabelSelect name="period" required defaultValue="" options={[
        { value: "", label: "Choose a period" },
        { value: "INTERWAR", label: getPeriodOptionLabel(intl, "INTERWAR"), readOnlyLabel: getPeriodLabel(intl, "INTERWAR") },
      ]} />
    </form>,
  );
  const select = screen.getByRole("combobox");
  expect(container.querySelector("form")).toBeInvalid();
  fireEvent.change(select, { target: { value: "INTERWAR" } });
  expect(container.querySelector(".option-label-select-value")).toHaveTextContent(/^Interwar$/);
  expect(screen.getByRole("option", { name: "Interwar (1918–1939)" })).toBeInTheDocument();
  expect(new FormData(container.querySelector("form")!).get("period")).toBe("INTERWAR");
  expect(container.querySelector("form")).toBeValid();
});

test("search period ranges appear in a tooltip on hover", async () => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <PeriodMultiSelect showRangeTooltips display="checkboxes" selected={[]} onChange={jest.fn()} />
    </IntlProvider>,
  );
  const checkbox = screen.getByRole("checkbox", { name: "Interwar" });
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  fireEvent.mouseOver(checkbox);
  expect(await screen.findByRole("tooltip")).toHaveTextContent("1918–1939");
});

test("event period choices include ranges while saved values use plain names", () => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <EditablePeriodSelectorField label="Periods" editable value={["INTERWAR"]} onChange={jest.fn()} onBlur={jest.fn()} />
    </IntlProvider>,
  );
  fireEvent.click(screen.getByText("Interwar"));
  expect(screen.getByRole("option", { name: /Interwar \(1918–1939\)/ })).toBeInTheDocument();
  fireEvent.blur(screen.getByRole("option", { name: /Interwar \(1918–1939\)/ }), { relatedTarget: document.body });
  expect(screen.getByText("Interwar")).toBeInTheDocument();
  expect(screen.queryByText(/1918|1939/)).not.toBeInTheDocument();
});

test.each([false, true])("event period values show their own ranges when editable is %s", async (editable) => {
  render(
    <IntlProvider locale="en" messages={messages}>
      <EditablePeriodSelectorField label="Periods" editable={editable} value={["WWI", "INTERWAR"]} onChange={jest.fn()} onBlur={jest.fn()} />
    </IntlProvider>,
  );
  const worldWar = screen.getByText("World War I");
  const interwar = screen.getByText("Interwar");
  fireEvent.mouseOver(worldWar);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(/^1914–1918$/);
  fireEvent.mouseOut(worldWar);
  await waitForElementToBeRemoved(() => screen.queryByRole("tooltip"));
  act(() => interwar.focus());
  expect(await screen.findByRole("tooltip")).toHaveTextContent(/^1918–1939$/);
});
