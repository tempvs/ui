import { fireEvent, render, screen } from "@testing-library/react";
import { IntlProvider } from "react-intl";

import ProfileFieldsPanel from "./ProfileFieldsPanel";

function renderProfileFields(editable: boolean) {
  const onInputChange = jest.fn();
  render(
    <IntlProvider locale="en">
      <ProfileFieldsPanel
        type="USER"
        state={{ alias: "ada" }}
        periods={[]}
        t={(_id, defaultMessage) => defaultMessage || ""}
        getPeriodLabel={() => ""}
        getPeriodOptionLabel={() => ""}
        editable={editable}
        onInputChange={onInputChange}
        onFieldBlur={jest.fn()}
        onLocationChange={jest.fn()}
      />
    </IntlProvider>,
  );
  return onInputChange;
}

test("public profile fields display an alias with an @ prefix", () => {
  renderProfileFields(false);
  expect(screen.getByText("@ada")).toBeInTheDocument();
});

test("editable profile fields keep the alias prefix separate from the input value", () => {
  const onInputChange = renderProfileFields(true);
  const alias = screen.getByDisplayValue("ada");
  expect(alias).toHaveAttribute("readonly");
  expect(alias.parentElement).toHaveTextContent("@");

  fireEvent.click(alias);
  expect(alias).not.toHaveAttribute("readonly");
  expect(alias.parentElement).toHaveTextContent("@");
  fireEvent.change(alias, { target: { value: "ada-lovelace" } });
  expect(onInputChange).toHaveBeenCalledWith({
    target: { name: "alias", value: "ada-lovelace" },
  });
});
