// Compiled alongside any problem whose supportTypes includes "ListNode".
// The Phase 3 harness builds these chains from the JSON array in a test's
// args, and flattens the returned chain back to an array before comparing.
public class ListNode
{
    public int val;
    public ListNode? next;

    public ListNode(int val = 0, ListNode? next = null)
    {
        this.val = val;
        this.next = next;
    }
}
