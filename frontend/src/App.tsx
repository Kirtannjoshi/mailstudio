import { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { AuthPage } from "./components/AuthPage";
import { Layout, type NavTab } from "./components/Layout";
import { Composer } from "./components/Composer";
import { TemplateList } from "./components/TemplateList";
import { TemplateEditor } from "./components/TemplateEditor";
import { CampaignHistory } from "./components/CampaignHistory";
import { SettingsView } from "./components/SettingsView";
import type { EmailTemplate } from "./lib/types";

function MailStudioApp() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>("templates");
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null | undefined>(
    undefined
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa]">
        <div className="text-[14px] text-[#737373]">Loading MailStudio</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  function handleTabChange(tab: NavTab) {
    setEditingTemplate(undefined);
    setActiveTab(tab);
  }

  return (
    <Layout activeTab={activeTab} onTabChange={handleTabChange}>
      {activeTab === "templates" && editingTemplate !== undefined ? (
        <TemplateEditor
          template={editingTemplate}
          onBack={() => setEditingTemplate(undefined)}
          onSaved={(saved) => setEditingTemplate(saved)}
        />
      ) : activeTab === "templates" ? (
        <TemplateList
          onNewTemplate={() => setEditingTemplate(null)}
          onEditTemplate={(tpl) => setEditingTemplate(tpl)}
        />
      ) : null}

      {activeTab === "compose" && <Composer />}
      {activeTab === "history" && <CampaignHistory />}
      {activeTab === "settings" && <SettingsView />}
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MailStudioApp />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
