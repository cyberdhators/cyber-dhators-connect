import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, User, ArrowLeft, Edit, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import usePageSEO from "@/hooks/usePageSEO";
import { blogPostMeta, blogPostUrl } from "@/seo/meta";
import { parseContentSlug, pickBySlug } from "@/lib/slug";
import { getErrorMessage } from "@/lib/utils";
import { requireSavedRecord } from "@/lib/savedRecord";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  author_id: string;
  created_at: string;
  updated_at: string;
  featured_image_url: string | null;
  profiles: {
    full_name: string;
    avatar_url: string;
  };
}

const BlogPost = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    checkUser();
    fetchPost();
  }, [slug]);

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    setUser(session?.user || null);
    
    if (session?.user) {
      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .eq('role', 'admin')
        .single();
      setIsAdmin(!!data);
    }
  };

  const fetchPost = async () => {
    try {
      const ref = parseContentSlug(slug);
      if (!ref) {
        setPost(null);
        return;
      }
      let query = supabase.from("blog_posts").select(`
          *,
          profiles (
            full_name,
            avatar_url
          )
        `);
      query = ref.kind === "id" ? query.eq("id", ref.id) : query.gte("id", ref.lower).lte("id", ref.upper);
      const { data, error } = await query;

      if (error) throw error;
      const found = pickBySlug((data as BlogPost[]) ?? [], slug!) ?? null;
      setPost(found);
      // Old /blog/<uuid> links and renamed posts: show the canonical address.
      if (found && blogPostUrl(found) !== `/blog/${slug}`) {
        navigate(blogPostUrl(found), { replace: true });
      }
    } catch (error) {
      toast({
        title: "Error loading post",
        description: getErrorMessage(error),
        variant: "destructive",
      });
      navigate("/blog");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      const { data: deleted, error } = await supabase
        .from("blog_posts")
        .delete()
        .eq("id", post!.id)
        .select("id")
        .single();

      if (error) throw error;
      requireSavedRecord(deleted);

      toast({
        title: "Success",
        description: "Blog post deleted successfully",
      });
      navigate("/blog");
    } catch (error) {
      toast({
        title: "Error deleting post",
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const canEdit = user && (isAdmin || post?.author_id === user.id);

  // Hooks must be called unconditionally
  usePageSEO(post ? blogPostMeta(post) : null);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="pt-24 pb-20 px-4">
          <div className="container mx-auto max-w-4xl text-center">
            <p className="text-muted-foreground">Loading post...</p>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="pt-24 pb-20 px-4">
          <div className="container mx-auto max-w-4xl text-center">
            <p className="text-muted-foreground">Post not found</p>
            <Button asChild className="mt-4">
              <Link to="/blog">Back to Blog</Link>
            </Button>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <article className="pt-24 pb-20 px-4">
        <div className="container mx-auto max-w-4xl">
          <div className="flex justify-between items-center mb-6">
            <Button
              variant="ghost"
              onClick={() => navigate("/blog")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Blog
            </Button>
            
            {canEdit && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => navigate(`/blog/edit/${post.id}`)}
                >
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Blog Post?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This action cannot be undone. This will permanently delete the blog post.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </div>

          {post.category && (
            <span className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-sm mb-4">
              {post.category}
            </span>
          )}

          <h1 className="text-4xl md:text-5xl font-bold mb-6">
            {post.title}
          </h1>

          {post.featured_image_url && (
            <div className="aspect-video overflow-hidden rounded-lg mb-8">
              <img
                src={post.featured_image_url}
                alt={post.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="flex items-center gap-6 text-muted-foreground mb-8 pb-8 border-b border-border">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4" />
              <span>Cyberdhators</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              <span>{new Date(post.created_at).toLocaleDateString()}</span>
            </div>
          </div>

          {post.excerpt && (
            <p className="text-lg text-muted-foreground mb-8 italic line-clamp-3">
              {post.excerpt}
            </p>
          )}

          <div className="prose prose-lg dark:prose-invert max-w-none">
            <div className="whitespace-pre-wrap text-foreground leading-relaxed">
              {post.content}
            </div>
          </div>
        </div>
      </article>

      <Footer />
    </div>
  );
};

export default BlogPost;
