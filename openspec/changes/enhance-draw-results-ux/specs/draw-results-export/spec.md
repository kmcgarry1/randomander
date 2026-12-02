# Spec Delta

## Purpose

Enables users to export and share the results of their draw (commander card, partner pair, or spark) as a downloadable image or clipboard-ready screenshot, capturing card artwork, details, and any active tags or theme information.

## ADDED Requirements

### Requirement: Exportable result image
The system SHALL provide a "Share results" button on completed draws that exports the result as an image. Users SHALL be able to download the image to their device or copy it to their clipboard.

#### Scenario: Exporting a single commander
- **WHEN** a user completes a draw and sees a single commander result
- **THEN** a "Share results" button appears below the card
- **AND** clicking the button presents export options (download/copy)
- **AND** the exported image includes full card artwork without separate color identity, card text, or redundant metadata

#### Scenario: Exporting a partner pair
- **WHEN** a user has a partner pair result
- **THEN** the exported image includes both cards side-by-side or stacked, with full card artwork visible

#### Scenario: Exporting multiple choice options
- **WHEN** a user completes a draw in choice mode (seeing 3+ options)
- **THEN** a "Share results" button appears floating at the center-bottom of the screen
- **AND** clicking the button exports all choice artwork as a clean responsive grid
- **AND** the exported image reflects the current viewport layout (single-column on mobile, multi-column on desktop)
- **AND** the grid includes uncropped artwork for every card, grouped under concise option labels

#### Scenario: Exporting with tags
- **WHEN** tags or themes have been generated for the result
- **THEN** the exported image includes visible tag/theme badges or labels
- **AND** users can preview the export before downloading or copying

### Requirement: Fallback for unsupported browsers
The system SHALL provide a graceful fallback when image export is not available. Users encountering browser or platform limitations SHALL see an informative message.

#### Scenario: Unsupported browser
- **WHEN** a user clicks "Share results" in a browser that lacks canvas support
- **THEN** the system displays a message explaining the limitation
- **AND** the button remains functional for browsers that do support export

### Requirement: Export format and quality
Downloaded images SHALL be in JPEG format at ~85% quality. Clipboard copies SHALL use PNG for browser compatibility. Both formats SHALL be properly sized for social media and messaging contexts. The image SHALL be legible at 100% scale on standard displays and responsive to the current result width, with height determined by the clean artwork composition.

#### Scenario: Image dimensions and responsive layout
- **WHEN** a user exports a result
- **THEN** the image uses the current result width and sizes its height to the clean export content
- **AND** desktop exports (wider layouts) differ from mobile exports (narrower layouts) of the same result, reflecting responsive breakpoints
- **AND** the image includes sufficient padding/margins around content

#### Scenario: Copied to clipboard
- **WHEN** a user selects "Copy to clipboard"
- **THEN** the image is copied as a PNG raster image ready to paste into messaging or image editing apps
- **AND** confirmation feedback is shown to the user via floating toast notification

#### Scenario: Downloaded to device
- **WHEN** a user selects "Download"
- **THEN** the image is downloaded with a descriptive filename (e.g., "randomander-commander-{date}.jpg")
- **AND** confirmation feedback is shown to the user via floating toast notification

### Requirement: Clean artwork presentation
The exported image SHALL contain only a short result heading, full card artwork, choice labels where applicable, and active theme badges. It SHALL omit application buttons, links, disclosures, separate rules text, color identity, type lines, prices, and repeated card names. The live result view SHALL retain its existing information and controls.

#### Scenario: Clean preview and output
- **WHEN** a user opens Share results after a draw completes
- **THEN** the preview shows the clean artwork composition with no application controls or redundant card metadata
- **AND** download and copy use that same composition without changing the live result view
