## Degradation

- mon-ingestion: severity warning, outage no; probe ingestion failed 1 consecutive checks, the rule fires at 1

## Start time

- ingestion: 2026-12-19T06:00:00Z (UTC, the first failed check of this run of failures)

## Blast radius

- ingestion: the ingestion: no new articles reach the feed

## Checks run and their output

````
ingestion FAIL run 1002 failure age 1.0h within window 18h
data-interface PASS unauthenticated read refused 401
feed-read PASS 2 rows
client-site PASS manifest with a name
not-paused PASS answered 401
````

## Checks not completed

none

## Ingestion log end

````
2026-11-24T04:21:07Z stub-ingest-step Error: stub source answered 503
2026-11-24T04:21:08Z stub-ingest-step Process completed with exit code 1.
````

## Latest changes

````
ai-news-frontend
aaaaaaa 2026-11-24T08:00:00Z stub frontend change
ai-news-backend
bbbbbbb 2026-11-23T08:00:00Z stub backend change
````

## First runbook step

- ingestion: open the newest run of ingest.yml in the Actions of ai-news-backend and read its first failed step; when no run completed in the window, check that its schedule is enabled.

A person executes any mitigation; nothing is rolled back by this workflow.

Rule: mon-ingestion
