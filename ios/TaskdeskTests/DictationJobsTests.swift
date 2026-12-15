import XCTest
@testable import Taskdesk

/// Dictation into a box (DictationJobs.swift): a recording whose transcription fails must stay on disk, as VoiceOutbox
/// keeps an unsent recording, so the spoken text can still be written down; only a delivered text may delete it.
final class DictationJobsTests: XCTestCase {
    private var file: URL!
    private var speechBefore: String?

    override func setUp() {
        super.setUp()
        speechBefore = UserDefaults.standard.string(forKey: SpeechToText.key)
        // Taskdesk transcribes (not Apple's speech on the phone): with no server the upload fails at once.
        UserDefaults.standard.set(SpeechToText.taskdesk, forKey: SpeechToText.key)
        file = FileManager.default.temporaryDirectory.appendingPathComponent("dictation-\(UUID().uuidString).wav")
        FileManager.default.createFile(atPath: file.path, contents: Data(repeating: 0, count: 44))
    }

    override func tearDown() {
        if let speechBefore { UserDefaults.standard.set(speechBefore, forKey: SpeechToText.key) } else { UserDefaults.standard.removeObject(forKey: SpeechToText.key) }
        try? FileManager.default.removeItem(at: file)
        super.tearDown()
    }

    @MainActor
    func testFailedTranscriptionKeepsTheRecording() async throws {
        XCTAssertFalse(SpeechToText.onDevice)
        let jobs = DictationJobs()
        var kept: [String] = []
        jobs.start(box: "task-1", file: file, heard: "", api: nil) { kept.append($0) }

        // The job fails (not paired); wait until it has run its failure path.
        let deadline = Date().addingTimeInterval(5)
        while jobs.error("task-1") == nil || !jobs.jobs.isEmpty {
            if Date() > deadline { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertNotNil(jobs.error("task-1"), "the transcription was expected to fail without a server")
        XCTAssertTrue(kept.isEmpty)

        XCTAssertTrue(FileManager.default.fileExists(atPath: file.path),
                      "a failed dictation deleted its recording: the spoken text cannot be written down again")
    }
}
