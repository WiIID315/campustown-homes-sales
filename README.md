# College-town home sales

An interactive site answering ten questions about home sales around college towns. It includes a filterable sales explorer, city and campus-area comparisons, and a map of city locations.

## Live site

https://wiild315.github.io/campustown-homes-sales/

## Data and methods

The site reads `data/college_town_home_sales.csv`, version 1.0, which contains 35,442 sales across 18 cities and towns near 11 university campuses.

Most graded price analyses include sales priced from $10,000 through $5,000,000, inclusive. This scope excludes 71 records: 40 below $10,000 and 31 above $5,000,000. These cutoffs define the analysis scope; they do not establish that every excluded sale is erroneous. Q2 uses all rows, Q3 compares mean-price rankings with all rows and with the scoped prices, and Q9 counts every row with a sale date.

Days on market is calculated as `contract_date - list_date`; records missing either date are excluded. Blank property-feature values are treated as Unknown, not No. City map markers use the median latitude and longitude of each city's sale records. Annual tax burden compares the sum of qualifying annual taxes with the sum of sale prices for scoped records with a positive tax amount below 10% of the sale price.

## Tools used

Built with HTML, CSS, and JavaScript. The map uses Leaflet 1.9.4 and OpenStreetMap tiles. GitHub Pages publishes the site. GitHub Copilot (Education) was the only AI coding agent used; the specific model was not identified.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
