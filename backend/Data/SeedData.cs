using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Data;

/// <summary>
/// Fills an empty database with three projects, their sprints and about 80 realistic tickets spread over
/// the last two weeks.
/// Dates are relative to "now", so whenever the app is started the dashboard has fresh unreviewed,
/// overdue and due-soon work to show. A fixed random seed keeps the data the same between runs.
/// History is built through the same rules the API uses (status changes and comments set the first
/// response, every change is an event), so seeded tickets look exactly like ones created in the app.
/// </summary>
public static class SeedData
{
    private const string Alex = "Alex Morgan";
    private const string Dana = "Dana Lee";
    private const string Sam = "Sam Patel";

    private static readonly (string Name, string Email)[] Customers =
    [
        ("Priya Nair", "priya@northwind.io"),
        ("Marco Ruiz", "m.ruiz@helios.dev"),
        ("Lena Fischer", "lena@cargoline.eu"),
        ("Tom Becker", "tom@brightpath.co"),
        ("Aisha Bello", "aisha@kindred.app"),
        ("Jon Okafor", "jon@studiomoss.com"),
        ("Mei Chen", "mei@lumenhq.io"),
        ("Omar Haddad", "omar@tidewater.org"),
        ("Sofia Rossi", "sofia@verdant.studio"),
        ("Daniel Kim", "daniel@quarrylabs.com"),
        ("Hannah Weber", "hannah@alpinehealth.de"),
        ("Lucas Martin", "lucas@fernbank.fr"),
        ("Grace Mensah", "grace@sundial.africa"),
        ("Ethan Brooks", "ethan@larkspur.io"),
        ("Yuki Tanaka", "yuki@kumo.jp"),
        ("Carlos Silva", "carlos@atlantico.com.br"),
    ];

    private static readonly (string Title, string Description)[] Issues =
    [
        ("Password reset email never arrives", "I requested a password reset three times in the last hour and nothing has arrived, not even in spam."),
        ("Charged twice for the annual plan", "My card statement shows two charges for the annual plan on the same day. Please refund the duplicate."),
        ("Calendar sync stopped working", "Events created since Monday are not showing up in Google Calendar. Reconnecting did not help."),
        ("Export to Excel has broken formatting", "Dates in the exported spreadsheet show as numbers and the currency column is missing its symbol."),
        ("Cannot upload files larger than 10 MB", "Uploads over 10 MB fail with 'Something went wrong'. Our plan should allow 100 MB."),
        ("Team member cannot see shared projects", "A colleague I invited yesterday sees an empty project list even though she has editor access."),
        ("Notifications sent in the wrong language", "My account is set to German but all email notifications arrive in English."),
        ("Report totals do not match the dashboard", "The monthly report says 1,240 orders but the dashboard shows 1,262 for the same period."),
        ("App is very slow in the afternoon", "Every day from about 14:00 the app takes 5 to 10 seconds to load each page."),
        ("How do I change the account owner?", "Our previous admin has left the company. How can I make myself the account owner?"),
        ("Search does not find archived items", "Searching for an archived customer by email returns no results, but I can see them in the archive."),
        ("Integration with Slack disconnected", "We got a message that the Slack integration was disconnected and reconnecting fails with an error."),
        ("Discount code not applied at checkout", "The code from your newsletter is accepted but the total does not change."),
        ("Duplicate contacts after CSV import", "Importing our contacts CSV created duplicates for everyone who was already in the system."),
        ("Request: dark mode for the web app", "Several of our team work late and would love a dark theme. Is that on the roadmap?"),
        ("Two-step verification codes rejected", "Codes from my authenticator app are rejected as invalid. My phone's time is set automatically."),
        ("Webhook payload missing order id", "The order.created webhook no longer includes the order id field since this week's update."),
        ("Need invoices with our VAT number", "Our finance team needs past invoices reissued with our VAT number, which we added last month."),
        ("Mobile app logs me out constantly", "The iOS app logs me out every time I switch to another app and back."),
        ("Bulk edit changes the wrong records", "Selecting 20 records and changing their status also changed records on the next page."),

        // Billing
        ("Refund issued for the wrong amount", "I was promised a full refund of 240 EUR but only 120 EUR arrived on my card."),
        ("Invoice sent to an old email address", "Invoices still go to a colleague who left. We changed the billing contact two months ago."),
        ("Card declined at checkout when renewing", "Renewal fails with 'card declined' although the same card works everywhere else."),
        ("Cannot downgrade to the monthly plan", "The Change plan page only offers upgrades. We want to move from annual to monthly."),
        ("Charged for seats we removed", "We removed four users last month but this month's bill still counts them."),

        // Accounts
        ("Login link expires too quickly", "The magic link in the email is already expired when I click it a minute later."),
        ("SSO setup fails with our identity provider", "Saving the SAML metadata from Entra ID gives 'Invalid certificate'. The certificate is valid until 2028."),
        ("Cannot remove a former employee's login", "A user who left last month still shows as active and the Remove button does nothing."),
        ("Invite email goes to spam", "Every invite we send to our own domain lands in the spam folder."),
        ("Password rules are not explained", "The form rejects my new password but does not say which rule it breaks."),

        // Technical
        ("Images do not load in the customer portal", "Product images show a broken icon in the portal since yesterday. They load fine in the admin."),
        ("API rate limit reached too early", "We get 429 responses after about 200 requests per minute. Our contract says 1,000."),
        ("Scheduled reports arrive twice", "The weekly summary is delivered two times, a few minutes apart, every Monday."),
        ("Time zone wrong on exported timestamps", "Exports show UTC although the account is set to Europe/Berlin."),
        ("Attachment preview shows a blank page", "Clicking a PDF attachment opens an empty preview. Downloading the file works."),
        ("Filters reset after refreshing the page", "Any filter I set on the orders list is gone when the page reloads."),
        ("Push notifications stopped on Android", "No push notifications since the last app update. They are enabled in the phone settings."),
        ("Printing a record cuts off the last column", "The print view drops the Status column on A4 paper in portrait."),
    ];

    private static readonly string[] FirstReplies =
    [
        "Thanks for reporting this. I'm looking into it now and will update you shortly.",
        "I can reproduce this on our side. Passing it to the engineering team with the details.",
        "Could you send a screenshot of the error and the time it happened? That will help us trace it.",
        "Thanks for the details. This looks related to a known issue we are already working on.",
    ];

    private static readonly string[] FollowUps =
    [
        "Engineering has a fix ready; it goes out with tonight's release.",
        "I've applied a fix to your account. Can you check whether it works for you now?",
        "Customer confirmed everything works again.",
        "Workaround shared with the customer while the permanent fix is in progress.",
    ];

    public static void EnsureSeeded(SupportDbContext db, TimeProvider time)
    {
        if (db.Projects.Any())
        {
            return;
        }

        var now = time.GetUtcNow().UtcDateTime;
        var builder = new HistoryBuilder(now);

        var tickets = Showcase(builder).Concat(History(builder, new Random(20261205), count: 66)).ToList();

        var billing = new Project { Key = "BILL", Name = "Billing", CreatedAt = now.AddDays(-60) };
        var technical = new Project { Key = "TECH", Name = "Technical", CreatedAt = now.AddDays(-60) };
        var accounts = new Project { Key = "ACCT", Name = "Accounts", CreatedAt = now.AddDays(-45) };

        // Most tickets are estimated; a few are left without points, as in a real backlog.
        var estimates = new Random(13);
        int[] sizes = [1, 2, 2, 3, 3, 3, 5, 5, 8, 13];
        foreach (var ticket in tickets)
        {
            ticket.Project = ProjectFor(ticket.Title, billing, technical, accounts);
            ticket.StoryPoints = estimates.NextDouble() < 0.12 ? null : sizes[estimates.Next(sizes.Length)];
            ticket.Type = TypeFor(ticket.Title);
            ticket.Labels = LabelsFor(ticket.Title);
        }

        PlanSprints(billing, tickets, now, running: true,
            activeGoal: "Clear the refund and invoice queue before month end",
            plannedGoal: "Self-service billing changes");
        PlanSprints(technical, tickets, now, running: true,
            activeGoal: "Stabilise webhooks and exports after the last release",
            plannedGoal: "Performance of the afternoon peak");
        // Accounts has only a planned sprint, so the "no active sprint" board and the Start flow are visible on first run.
        PlanSprints(accounts, tickets, now, running: false,
            activeGoal: null,
            plannedGoal: "Sign-in problems: SSO, two-factor and password resets");

        db.Projects.AddRange(billing, technical, accounts);
        db.Tickets.AddRange(tickets);
        db.SaveChanges();
    }

    private static readonly string[] BillingWords =
        ["refund", "charged", "invoice", "billing", "discount", "vat", "plan", "seat", "checkout"];

    private static readonly string[] AccountWords =
        ["password", "login", "sso", "two-factor", "two-step", "verification", "invite", "owner", "team member", "logs me out"];

    private static TicketType TypeFor(string title)
    {
        var lower = title.ToLowerInvariant();
        if (lower.StartsWith("request") || lower.StartsWith("need ") || lower.Contains("downgrade"))
        {
            return TicketType.Request;
        }

        if (lower.StartsWith("how do i") || lower.Contains("not explained"))
        {
            return TicketType.Question;
        }

        string[] outage = ["crash", "500", "flooding", "disconnected", "stopped", "slow", "logs me out", "rate limit"];
        return outage.Any(lower.Contains) ? TicketType.Incident : TicketType.Bug;
    }

    private static readonly (string Label, string[] Words)[] LabelWords =
    [
        ("export", ["export", "csv", "excel", "report", "print"]),
        ("invoicing", ["invoice", "vat"]),
        ("payments", ["refund", "charged", "card", "discount", "checkout", "plan", "seat"]),
        ("sign-in", ["login", "sso", "password", "two-", "verification", "logs me out"]),
        ("mobile", ["mobile", "android", "ios", "push"]),
        ("integrations", ["webhook", "api", "integration", "slack", "calendar"]),
        ("performance", ["slow", "rate limit"]),
        ("email", ["email", "notification", "invite"]),
    ];

    private static List<string> LabelsFor(string title)
    {
        var lower = title.ToLowerInvariant();
        return LabelWords.Where(l => l.Words.Any(lower.Contains)).Select(l => l.Label).Order(StringComparer.Ordinal).Take(3).ToList();
    }

    private static Project ProjectFor(string title, Project billing, Project technical, Project accounts)
    {
        var lower = title.ToLowerInvariant();
        if (BillingWords.Any(lower.Contains))
        {
            return billing;
        }

        return AccountWords.Any(lower.Contains) ? accounts : technical;
    }

    /// <summary>
    /// Gives a project a finished sprint, a running one and a planned one (or only a planned one), and leaves the
    /// rest in the backlog. Sprint dates are relative to now so "days left" always reads sensibly.
    /// </summary>
    private static void PlanSprints(Project project, List<Ticket> all, DateTime now, bool running, string? activeGoal, string plannedGoal)
    {
        var today = DateOnly.FromDateTime(now);
        var mine = all.Where(t => t.Project == project).OrderBy(t => t.CreatedAt).ToList();
        var done = mine.Where(t => t.Status is TicketStatus.Resolved or TicketStatus.Closed).ToList();
        var open = mine.Where(t => t.Status is TicketStatus.Open or TicketStatus.InProgress).OrderByDescending(t => t.CreatedAt).ToList();
        var number = 1;

        Sprint Add(SprintState state, string? goal, DateOnly? start, DateOnly? end, IEnumerable<Ticket> tickets, DateTime? completedAt = null)
        {
            var sprint = new Sprint
            {
                Project = project,
                Name = $"Sprint {number++}",
                Goal = goal,
                StartDate = start,
                EndDate = end,
                State = state,
                CreatedAt = now.AddDays(-30 + number),
                CompletedAt = completedAt,
            };
            foreach (var ticket in tickets)
            {
                ticket.Sprint = sprint;
            }

            project.Sprints.Add(sprint);
            return sprint;
        }

        if (running)
        {
            // The oldest finished work went out in the previous sprint. Their history is moved back into that sprint:
            // each is finished (first Resolved or Closed) one by one after its first day, so the burndown starts at the
            // total in any time zone, and has no activity after it was completed, so the burndown reaches zero.
            var completedStart = today.AddDays(-24).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var completedAt = now.AddDays(-10);
            var firstDay = completedStart.AddDays(1);
            var finished = done.Take(done.Count / 2).OrderBy(FirstDone).ToList();
            for (var i = 0; i < finished.Count; i++)
            {
                var ticket = finished[i];
                var finishedBy = firstDay + (completedAt - firstDay) * (i + 1) / (finished.Count + 1);
                // Later work after the first Resolved (closing, a follow-up) keeps its gap but must end by completion.
                var shift = Math.Max(Math.Max(0, (FirstDone(ticket) - finishedBy).Ticks), (ticket.UpdatedAt - completedAt).Ticks);
                if (shift > 0)
                {
                    ShiftBack(ticket, TimeSpan.FromTicks(shift));
                }
            }
            Add(SprintState.Completed, "Catch up on the older backlog", today.AddDays(-24), today.AddDays(-10),
                finished, completedAt: completedAt);

            // The running sprint holds recent work finished since it started and most of what is in flight.
            var activeStart = today.AddDays(-9);
            var activeStartUtc = activeStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var inFlight = open.Take(Math.Max(3, open.Count / 2)).ToList();
            var finishedRecently = done.Skip(done.Count / 2)
                .Where(t => t.Events.Where(e => e.Field == TicketFields.Status).All(e => e.CreatedAt >= activeStartUtc))
                .Take(6);
            Add(SprintState.Active, activeGoal, activeStart, today.AddDays(5), finishedRecently.Concat(inFlight));

            Add(SprintState.Planned, plannedGoal, null, null, open.Skip(inFlight.Count).Take(2));
        }
        else
        {
            Add(SprintState.Planned, plannedGoal, null, null, open.Take(4));
        }
    }

    /// <summary>When a finished ticket was first moved to Resolved or Closed.</summary>
    private static DateTime FirstDone(Ticket ticket) => ticket.Events
        .Where(e => e.Field == TicketFields.Status && e.ToValue is nameof(TicketStatus.Resolved) or nameof(TicketStatus.Closed))
        .Min(e => e.CreatedAt);

    /// <summary>Moves a ticket's whole history earlier, keeping every gap (and so its response state) as it was.</summary>
    private static void ShiftBack(Ticket ticket, TimeSpan by)
    {
        ticket.CreatedAt -= by;
        ticket.UpdatedAt -= by;
        ticket.ResponseDueAt -= by;
        ticket.FirstResponseAt -= by;
        foreach (var e in ticket.Events)
        {
            e.CreatedAt -= by;
        }

        foreach (var c in ticket.Comments)
        {
            c.CreatedAt -= by;
        }
    }

    /// <summary>Hand-made tickets that guarantee every tile and badge has an example.</summary>
    private static IEnumerable<Ticket> Showcase(HistoryBuilder b)
    {
        // Unreviewed and already past the 4h target.
        yield return b.Finish(b.New("Refund not processed after cancellation",
            "I cancelled my subscription last week but the refund still hasn't reached my card. Order #48213.",
            Customers[0], TicketPriority.High, hoursAgo: 7));

        // Assigned but not answered, due within the hour.
        var sso = b.New("SSO login loops on Safari",
            "Since yesterday, signing in with SSO on Safari redirects back to the login page in a loop. Chrome works.",
            Customers[1], TicketPriority.High, hoursAgo: 3.5);
        b.Assign(sso, Sam, Alex, hoursAgo: 3.2);
        yield return b.Finish(sso);

        var webhook = b.New("Webhook retries flooding our endpoint",
            "Since last week's release, our order.updated webhook is delivered dozens of times per event.\nThis is filling our queue and creating duplicate shipments. Please advise urgently.",
            Customers[2], TicketPriority.High, hoursAgo: 30);
        b.Assign(webhook, Alex, Alex, hoursAgo: 29.5);
        b.Move(webhook, TicketStatus.InProgress, Alex, hoursAgo: 29);
        b.Comment(webhook, Alex, "Reproduced on staging: the retry worker ignores the 200 when the response takes over 10s. Escalated to the platform team.", hoursAgo: 28.9);
        b.Comment(webhook, Dana, "Platform team is deploying a fix to the retry timeout this afternoon.", hoursAgo: 2);
        yield return b.Finish(webhook);

        yield return b.Finish(b.New("Dashboard charts load very slowly",
            "The analytics dashboard takes over 20 seconds to render charts for the last 90 days.",
            Customers[3], TicketPriority.Medium, hoursAgo: 15));

        var export = b.New("Cannot export invoices to CSV",
            "The export button spins and nothing downloads since this morning.",
            Customers[4], TicketPriority.Medium, hoursAgo: 26);
        b.Assign(export, Dana, Alex, hoursAgo: 25);
        b.Move(export, TicketStatus.InProgress, Dana, hoursAgo: 24.5);
        b.Comment(export, Dana, "Found the cause: invoices with a credit note break the export. Working on a fix.", hoursAgo: 4);
        yield return b.Finish(export);

        yield return b.Finish(b.New("Request to add a second admin seat",
            "We'd like a second administrator on our account so that two people can manage billing.",
            Customers[5], TicketPriority.Low, hoursAgo: 48));

        var typo = b.New("Typo in password reset email",
            "The password reset email says 'pasword' in the subject line.",
            Customers[6], TicketPriority.Low, hoursAgo: 60);
        b.Assign(typo, Dana, Dana, hoursAgo: 50);
        b.Comment(typo, Dana, "Thanks for spotting it! Fixed in the template.", hoursAgo: 49);
        b.Move(typo, TicketStatus.Resolved, Dana, hoursAgo: 30);
        yield return b.Finish(typo);

        var billing = b.New("Billing address will not save",
            "When I update the billing address and click Save, the old address comes back after a refresh.",
            Customers[7], TicketPriority.Medium, hoursAgo: 100);
        b.Assign(billing, Sam, Alex, hoursAgo: 98);
        b.Move(billing, TicketStatus.InProgress, Sam, hoursAgo: 97);
        b.Comment(billing, Sam, "A validation rule rejected postcodes with spaces. Fixed and deployed.", hoursAgo: 80);
        b.Move(billing, TicketStatus.Resolved, Sam, hoursAgo: 79);
        b.Move(billing, TicketStatus.Closed, Sam, hoursAgo: 60);
        yield return b.Finish(billing);

        yield return b.Finish(b.New("Two-factor codes arrive late",
            "SMS codes for two-factor login take 3 to 5 minutes to arrive, so they have expired by then.",
            Customers[8], TicketPriority.High, hoursAgo: 1.5));

        yield return b.Finish(b.New("Invoice PDF shows wrong VAT number",
            "The VAT number on our latest invoice PDF belongs to a different company.",
            Customers[2], TicketPriority.Medium, hoursAgo: 30));

        var bulk = b.New("API returns 500 on bulk update",
            "PATCH /v2/records with more than 50 items returns a 500 error. Smaller batches work.",
            Customers[9], TicketPriority.High, hoursAgo: 9);
        b.Assign(bulk, Dana, Alex, hoursAgo: 8.5);
        yield return b.Finish(bulk);

        yield return b.Finish(b.New("Cannot invite teammates",
            "The Invite button on the team page is greyed out even though we have free seats.",
            Customers[10], TicketPriority.Medium, hoursAgo: 20));

        yield return b.Finish(b.New("Mobile app crashes on login",
            "The Android app crashes immediately after I enter my password. Version 5.2.0, Pixel 8.",
            Customers[11], TicketPriority.High, hoursAgo: 24));

        yield return b.Finish(b.New("Need a data export for our audit",
            "Our auditors need a full export of account activity for the last 12 months.",
            Customers[12], TicketPriority.Low, hoursAgo: 5));
    }

    /// <summary>Older tickets at various stages, so lists, sorting and workload look like a real queue.</summary>
    private static IEnumerable<Ticket> History(HistoryBuilder b, Random rng, int count)
    {
        string[] team = [Alex, Dana, Sam];

        for (var i = 0; i < count; i++)
        {
            var (title, description) = Issues[i % Issues.Length];
            var customer = Customers[rng.Next(Customers.Length)];
            var priority = (TicketPriority)rng.Next(3);
            var created = 30 + rng.NextDouble() * (14 * 24 - 30); // between 30 hours and 14 days ago
            var ticket = b.New(title, description, customer, priority, created);

            var agent = team[rng.Next(team.Length)];
            var roll = rng.NextDouble();

            // The first reply lands somewhere between well inside and 50% past the target, so some are missed.
            var target = ResponseTargets.TargetFor(priority).TotalHours;
            var replied = Math.Max(1, created - rng.NextDouble() * target * 1.5);

            // Assigned shortly before the reply, but never before the ticket existed nor after the reply.
            var assigned = Math.Min(created - 0.2, replied + 0.1);
            b.Assign(ticket, agent, Alex, hoursAgo: assigned > replied ? assigned : (created + replied) / 2);
            b.Comment(ticket, agent, FirstReplies[rng.Next(FirstReplies.Length)], hoursAgo: replied);

            if (roll < 0.08)
            {
                // Reviewed and answered but still Open (waiting on the customer).
            }
            else
            {
                var started = Math.Max(0.5, replied - 0.1);
                b.Move(ticket, TicketStatus.InProgress, agent, hoursAgo: started);

                if (roll >= 0.25)
                {
                    var resolved = Math.Max(0.3, started * rng.NextDouble());
                    b.Comment(ticket, agent, FollowUps[rng.Next(FollowUps.Length)], hoursAgo: (started + resolved) / 2);
                    b.Move(ticket, TicketStatus.Resolved, agent, hoursAgo: resolved);

                    if (roll >= 0.55)
                    {
                        b.Move(ticket, TicketStatus.Closed, agent, hoursAgo: Math.Max(0.1, resolved * 0.5));
                    }
                }
            }

            yield return b.Finish(ticket);
        }
    }

    /// <summary>Builds a ticket's history with the same side effects the services apply.</summary>
    private sealed class HistoryBuilder(DateTime now)
    {
        private DateTime At(double hoursAgo) => now.AddHours(-hoursAgo);

        public Ticket New(string title, string description, (string Name, string Email) customer, TicketPriority priority, double hoursAgo)
        {
            var created = At(hoursAgo);
            var ticket = new Ticket
            {
                Title = title,
                Description = description,
                CustomerName = customer.Name,
                CustomerEmail = customer.Email,
                Priority = priority,
                Status = TicketStatus.Open,
                CreatedAt = created,
                UpdatedAt = created,
                ResponseDueAt = ResponseTargets.DueAt(created, priority),
            };
            ticket.Events.Add(new TicketEvent { Field = TicketFields.Created, Actor = "Support inbox", CreatedAt = created });
            return ticket;
        }

        public void Assign(Ticket ticket, string assignee, string by, double hoursAgo)
        {
            ticket.Events.Add(new TicketEvent
            {
                Field = TicketFields.Assignee, FromValue = ticket.Assignee, ToValue = assignee, Actor = by, CreatedAt = At(hoursAgo),
            });
            ticket.Assignee = assignee;
        }

        public void Comment(Ticket ticket, string author, string text, double hoursAgo)
        {
            var at = At(hoursAgo);
            ticket.Comments.Add(new Comment { Author = author, Text = text, CreatedAt = at });
            ticket.FirstResponseAt = ticket.FirstResponseAt is { } first && first <= at ? first : at;
        }

        public void Move(Ticket ticket, TicketStatus to, string by, double hoursAgo)
        {
            var at = At(hoursAgo);
            ticket.Events.Add(new TicketEvent
            {
                Field = TicketFields.Status, FromValue = ticket.Status.ToString(), ToValue = to.ToString(), Actor = by, CreatedAt = at,
            });
            if (ticket.Status == TicketStatus.Open && (ticket.FirstResponseAt is null || ticket.FirstResponseAt > at))
            {
                ticket.FirstResponseAt = at;
            }
            ticket.Status = to;
        }

        /// <summary>Sets UpdatedAt to the latest activity and Version to 1 + the number of recorded changes.</summary>
        public Ticket Finish(Ticket ticket)
        {
            var times = ticket.Events.Select(e => e.CreatedAt).Concat(ticket.Comments.Select(c => c.CreatedAt));
            ticket.UpdatedAt = times.Append(ticket.CreatedAt).Max();
            ticket.Version = 1 + ticket.Events.Count(e => e.Field != TicketFields.Created);
            return ticket;
        }
    }
}
