import XCTest
@testable import Taskdesk

/// A reply that fails after the person left the chat puts its text back with `Drafts.restore` (TaskDetailView send).
/// When the chat was opened again meanwhile, its new reply box must keep that text: the next keystroke must not
/// overwrite the restored draft with only what was typed in the new box.
final class DraftBoxRestoreTests: XCTestCase {
    private let taskId = "repro-draft-restore"

    override func setUp() {
        super.setUp()
        Drafts.set(taskId, "")
    }

    override func tearDown() {
        Drafts.set(taskId, "")
        super.tearDown()
    }

    @MainActor
    func testRestoredTextSurvivesTypingInTheReopenedChat() {
        // The send emptied the box (`draft = ""`), so the reopened chat's box starts empty.
        let reopened = DraftBox(taskId: taskId)
        XCTAssertEqual(reopened.text, "")

        // The old screen's send fails now: its text goes back into the saved draft.
        Drafts.restore(taskId, "Please deploy the fix to staging")
        XCTAssertEqual(Drafts.get(taskId), "Please deploy the fix to staging")

        // The person types one letter in the reopened chat.
        reopened.text += "A"

        // The unsent reply must still be there, in the saved draft and in the box the person sees.
        XCTAssertTrue(Drafts.get(taskId).contains("Please deploy the fix to staging"),
                      "the restored text was overwritten by the reopened box: \(Drafts.get(taskId))")
        XCTAssertTrue(reopened.text.contains("Please deploy the fix to staging"),
                      "the reopened box never shows the restored text: \(reopened.text)")
    }
}
