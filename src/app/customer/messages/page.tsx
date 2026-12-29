import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, MessageCircle, ShieldCheck } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import ChatWorkspace from "@/components/chat/chat-workspace";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyApplications } from "@/lib/actions/applications";
import { getMyConversations, getOrCreateConversation } from "@/lib/actions/chat";
import {
  formatApplicationStatus,
  getApplicationProfessional,
} from "@/lib/applications/format";
import { chatId } from "@/lib/chat/format";
import type { ChatApplicationShortcut } from "@/lib/chat/types";
import { isChatUuid } from "@/lib/chat/validation";

type CustomerMessagesPageProps = {
  searchParams: Promise<{
    application?: string | string[];
    conversation?: string | string[];
  }>;
};

export default function CustomerMessagesPage({
  searchParams,
}: CustomerMessagesPageProps) {
  return (
    <Suspense
      fallback={
        <main className="customer-dashboard">
          <div className="customer-loading">Loading your messages…</div>
        </main>
      }
    >
      <CustomerMessagesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomerMessagesContent({
  searchParams,
}: CustomerMessagesPageProps) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success
    ? (roleResult.roles as string[])
    : [];
  if (roles.includes("admin")) redirect("/admin");
  if (
    !roleResult.success ||
    (!roles.includes("hirer") && !roles.includes("both"))
  ) {
    return <RolePlaceholder role="customer" />;
  }

  let notice: string | null = null;
  const requestedApplicationId = chatId(params.application);

  if (requestedApplicationId) {
    const opened = await getOrCreateConversation(requestedApplicationId);

    if (opened.success) {
      redirect(`/customer/messages?conversation=${opened.conversationId}`);
    }

    notice = opened.error;
  }

  const [profileResult, conversationsResult, applicationsResult] =
    await Promise.all([
      getMyProfile(),
      getMyConversations(),
      getMyApplications(),
    ]);

  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const conversations = conversationsResult.success
    ? conversationsResult.conversations
    : [];
  const applications = applicationsResult.success
    ? applicationsResult.applications
    : [];
  const startableApplications: ChatApplicationShortcut[] = applications.map(
    (application) => {
      const professional = getApplicationProfessional(application);

      return {
        applicationId: application.id,
        jobId: application.job_id,
        jobTitle: application.job.title,
        professionalId: application.professional_id,
        professionalName: professional?.full_name ?? null,
        professionalAvatarUrl: professional?.avatar_url ?? null,
        professionalCity: professional?.city ?? null,
        professionalArea: professional?.area ?? null,
        statusLabel: formatApplicationStatus(application.status),
        href: `/customer/messages?application=${encodeURIComponent(application.id)}`,
      };
    }
  );
  const noApplicationsYet =
    applicationsResult.success &&
    applications.length === 0 &&
    conversationsResult.success &&
    conversations.length === 0;
  const requestedConversationId = chatId(params.conversation);
  const initialConversationId =
    requestedConversationId &&
    isChatUuid(requestedConversationId) &&
    conversations.some(
      (conversation) => conversation.id === requestedConversationId
    )
      ? requestedConversationId
      : null;

  return (
    <div className="customer-dashboard">
      <CustomerNav
        fullName={fullName}
        avatarUrl={profile?.avatar_url ?? null}
        activePage="messages"
      />
      <main className="customer-dashboard-main customer-jobs-main messages-main">
        <section
          className="jobs-hero messages-hero"
          aria-labelledby="messages-title"
        >
          <div className="jobs-hero-copy">
            <span className="customer-eyebrow">
              <span /> PRIVATE CUSTOMER–EXPERT CHAT
            </span>
            <h1 id="messages-title">Messages</h1>
            <p>
              Talk directly with the professionals who applied to your jobs.
              Each conversation is private to you and that professional, and
              stays linked to its application and job.
            </p>
            <div className="jobs-hero-actions">
              <Link
                className="customer-button customer-button-primary"
                href="/customer/applications"
              >
                View Applications <ArrowRight size={15} />
              </Link>
              <Link
                className="customer-button customer-button-secondary"
                href="/customer/jobs"
              >
                My Jobs
              </Link>
            </div>
          </div>
          <div
            className="jobs-hero-art messages-hero-art"
            aria-hidden="true"
          >
            <span className="jobs-art-orbit" />
            <span className="jobs-art-icon">
              <MessageCircle size={24} />
            </span>
            <div>
              <small>KAAMHUB MESSAGES</small>
              <b>
                One private thread,
                <br />
                per application.
              </b>
            </div>
          </div>
        </section>

        <section
          className="customer-section messages-listing"
          aria-labelledby="messages-list-title"
        >
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">
                <span /> YOUR CONVERSATIONS
              </span>
              <h2 id="messages-list-title">Inbox</h2>
            </div>
            <p>
              <ShieldCheck size={13} aria-hidden="true" /> Only you and the
              professional on each application can read these messages.
            </p>
          </div>

          {notice && (
            <p className="messages-notice" role="alert">
              {notice}
            </p>
          )}

          {noApplicationsYet ? (
            <div className="customer-empty jobs-empty-state messages-empty-state">
              <span className="customer-empty-icon">
                <MessageCircle size={22} aria-hidden="true" />
              </span>
              <div>
                <h3>No applications to message yet.</h3>
                <p>
                  When professionals apply to your posted jobs, their
                  applications will appear here so you can start a private
                  conversation. Review existing applications or check your jobs
                  to see who has applied.
                </p>
                <div className="jobs-empty-actions">
                  <Link
                    className="customer-button customer-button-primary"
                    href="/customer/applications"
                  >
                    View Applications <ArrowRight size={15} />
                  </Link>
                  <Link
                    className="customer-button customer-button-secondary"
                    href="/customer/jobs"
                  >
                    My Jobs
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <ChatWorkspace
              viewerId={user.id}
              initialConversations={conversations}
              initialConversationsError={
                conversationsResult.success ? null : conversationsResult.error
              }
              initialConversationId={initialConversationId}
              startableApplications={startableApplications}
              startableApplicationsError={
                applicationsResult.success ? null : applicationsResult.error
              }
            />
          )}
        </section>

        <footer className="customer-dashboard-footer">
          <span>KaamHub · Good help, closer to home.</span>
          <Link href="/customer">Back to your dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
