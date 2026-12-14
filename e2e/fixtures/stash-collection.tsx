import React from "react";
import { createRoot } from "react-dom/client";
import { IntlProvider } from "react-intl";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import "../../src/index.css";
import "bootstrap/dist/css/bootstrap.css";
import "../../src/App.css";
import StashPage from "../../src/profile/StashPage";

createRoot(document.getElementById("root")!).render(
  <IntlProvider locale="en" messages={{}}>
    <BrowserRouter>
      <Routes>
        <Route path="/stash/:id" element={<StashPage />} />
        <Route path="/stash/:id/items/:itemId" element={<p>Item details</p>} />
      </Routes>
    </BrowserRouter>
  </IntlProvider>,
);
