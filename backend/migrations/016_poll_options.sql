-- Additional settings from the requested poll creation form.
ALTER TABLE dbo.polls ADD pinned bit NOT NULL DEFAULT 0,allow_add_options bit NOT NULL DEFAULT 0,
 hide_results_until_vote bit NOT NULL DEFAULT 0,anonymous_voters bit NOT NULL DEFAULT 1;
