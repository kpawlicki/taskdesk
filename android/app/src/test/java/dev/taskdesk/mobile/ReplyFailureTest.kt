package dev.taskdesk.mobile

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/** A reply that did not go out comes back whole, to the task and the server it was written for (#3117, #3119). */
class ReplyFailureTest {
    private val root: File = Files.createTempDirectory("reply-failure").toFile()
    private val ctx = FakeContext(root)

    @After fun tearDown() { root.deleteRecursively() }

    /**
     * ChatScreen clears the composer's files before the send (`files = emptyList()`) and Store.reply hands only the text
     * back through `failed`, on the offline path and when an upload or the send fails. So the attached files cannot come
     * back, and a reply of only files leaves nothing. Store needs an Application and a main dispatcher and the composer
     * is a Composable, so this checks the one way back Store has: its failure callback must carry the files.
     */
    @Test
    fun aFailedReplyGivesItsFilesBack() {
        val reply = Store::class.java.declaredMethods.single { it.name == "reply" }
        val failed = reply.genericParameterTypes.last().typeName
        assertTrue(
            "Store.reply's failure callback is $failed: only the text comes back, the attached files are lost",
            failed.contains("java.util.List") && failed.contains("android.net.Uri"),
        )
    }

    /**
     * The person sends on server A, switches to server B while it is still going (switchable() only waits for a voice
     * message), and the send then fails. Store.reply knows the server it sent on: the text goes into A's put-aside
     * drafts (Drafts.restoreOn, ServerFiles), never into the live "drafts", which are B's by then. Back on A it waits.
     */
    @Test
    fun aReplyThatFailsAfterASwitchWaitsInItsOwnServersTask() {
        val taskOnA = "task-on-a"
        // A draft of that task already waits on A: the failed text goes in front of it, nothing is lost.
        Drafts.set(ctx, taskOnA, "more")
        // Store.moveTo(B): ServerFiles.stash(A), ServerFiles.restore(B).
        ServerFiles.stash(ctx, "server-a")
        ServerFiles.restore(ctx, "server-b")
        // The reply of A's task fails now (Store.reply's catch): sent on A, B is current.
        assertTrue("handled on A, not by the open screen of B", Drafts.restoreOn(ctx, "server-a", "server-b", taskOnA, "my reply"))
        assertEquals("not in B's live drafts", "", Drafts.get(ctx, taskOnA))
        // Back to A.
        ServerFiles.stash(ctx, "server-b")
        ServerFiles.restore(ctx, "server-a")
        assertEquals("the failed reply must wait in A's task", "my reply\n\nmore", Drafts.get(ctx, taskOnA))
        // And it is not left in B's drafts.
        ServerFiles.stash(ctx, "server-a")
        ServerFiles.restore(ctx, "server-b")
        assertEquals("", Drafts.get(ctx, taskOnA))
    }

    /** No switch: the reply box's own callback puts it back as before (restoreOn leaves the drafts alone). */
    @Test
    fun aReplyThatFailsOnTheSameServerGoesBackThroughTheBox() {
        assertFalse(Drafts.restoreOn(ctx, "server-a", "server-a", "t", "my reply"))
        assertEquals("", Drafts.get(ctx, "t"))
    }

    /** A server that was removed meanwhile (its folder gone) or the demo keeps nothing, and no folder comes back. */
    @Test
    fun aRemovedServerOrTheDemoKeepsNothing() {
        assertTrue(Drafts.restoreOn(ctx, "gone", "server-b", "t", "my reply"))
        assertTrue(Drafts.restoreOn(ctx, SavedServers.DEMO, "server-b", "t", "my reply"))
        assertEquals("", Drafts.get(ctx, "t"))
        assertFalse(File(File(ctx.noBackupFilesDir, "servers"), SavedServers.hash("gone")).exists())
    }
}
