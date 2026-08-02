// Compiled alongside any problem whose supportTypes includes "TreeNode".
// Test args use LeetCode's level order array form, where null marks an
// absent child, so [4,2,7,1,3,6,9] and [1,null,2] both round trip.
public class TreeNode
{
    public int val;
    public TreeNode? left;
    public TreeNode? right;

    public TreeNode(int val = 0, TreeNode? left = null, TreeNode? right = null)
    {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
