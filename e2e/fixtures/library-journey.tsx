import React from "react";
import { createRoot } from "react-dom/client";
import { IntlProvider } from "react-intl";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.css";
import "../../src/App.css";
import LibraryPage from "../../src/library/LibraryPage";
import OnboardingHome from "../../src/onboarding/OnboardingHome";

createRoot(document.getElementById("root")!).render(
  <IntlProvider locale="en" messages={{}} onError={() => undefined}>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<OnboardingHome key="wall" userId="profile-learner" />} />
        <Route path="/setup" element={<OnboardingHome key="setup" userId="profile-learner" showSetup />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/library/guide" element={<LibraryPage view="guide" />} />
        <Route path="/library/proposals" element={<LibraryPage view="pending-proposals" />} />
        <Route
          path="/library/period/:period"
          element={<LibraryPage view="period" />}
        />
      </Routes>
    </BrowserRouter>
  </IntlProvider>,
);
