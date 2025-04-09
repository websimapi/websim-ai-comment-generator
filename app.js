// Connection to the WebsimSocket for database operations
const room = new WebsimSocket();

// Import React and ReactDOM
import React from 'react';
import ReactDOM from 'react-dom/client';

// React component for the app
const App = () => {
  const [loading, setLoading] = React.useState(true);
  const [comments, setComments] = React.useState([]);
  const [creations, setCreations] = React.useState([]);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [isProcessingComments, setIsProcessingComments] = React.useState(false);
  const [creatorUsername, setCreatorUsername] = React.useState('');

  // Get comments from the project metadata
  const getCommentsFromMetadata = async () => {
    try {
      // Get the creator username
      let creator = await window.websim.getCreatedBy();
      setCreatorUsername(creator.username);
      
      // Get project ID and metadata
      const project = await window.websim.getCurrentProject();
      const response = await fetch(`/api/v1/projects/${project.id}`);
      const data = await response.json();
      
      // Extract comments from metadata (assuming they are in description or some property)
      // This is a placeholder - you'll need to adjust based on where comments are actually stored
      let extractedComments = [];
      
      if (data.project && data.project.description) {
        // Try to parse comments from description or other fields
        extractedComments = data.project.description.split('\n')
          .filter(line => line.trim().length > 0)
          .map(comment => ({ text: comment.trim(), id: generateId(comment) }));
      }
      
      return extractedComments;
    } catch (error) {
      console.error('Error fetching comments from metadata:', error);
      return [];
    }
  };

  // Generate a unique ID for a comment
  const generateId = (text) => {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString();
  };

  // Process comments to generate creations
  const processComments = async (comments) => {
    setIsProcessingComments(true);
    
    for (const comment of comments) {
      // Check if creation already exists for this comment
      const existingCreations = room.collection('creation')
        .filter({ commentId: comment.id })
        .getList();
      
      if (existingCreations.length === 0) {
        // Generate HTML/CSS/JS based on the comment using AI
        try {
          const completion = await websim.chat.completions.create({
            messages: [
              {
                role: "system",
                content: "You are a helpful assistant that creates HTML, CSS, and JavaScript based on user comments. Create a beautiful, responsive, and interactive component."
              },
              {
                role: "user",
                content: comment.text
              }
            ]
          });
          
          // Parse the response to extract HTML, CSS, and JS
          const generatedContent = parseAIResponse(completion.content);
          
          // Store in database
          await room.collection('creation').create({
            commentId: comment.id,
            comment: comment.text,
            html: generatedContent.html,
            css: generatedContent.css,
            javascript: generatedContent.javascript,
            timestamp: new Date().toISOString(),
            name: generateNameFromComment(comment.text)
          });
        } catch (error) {
          console.error('Error generating content for comment:', error);
        }
      }
    }
    
    setIsProcessingComments(false);
  };

  // Parse the AI response to extract HTML, CSS, and JS
  const parseAIResponse = (response) => {
    // Default empty content
    const content = {
      html: '',
      css: '',
      javascript: ''
    };
    
    // Try to extract code blocks
    const htmlMatch = response.match(/```html\n([\s\S]*?)\n```/);
    const cssMatch = response.match(/```css\n([\s\S]*?)\n```/);
    const jsMatch = response.match(/```(javascript|js)\n([\s\S]*?)\n```/);
    
    if (htmlMatch) content.html = htmlMatch[1];
    if (cssMatch) content.css = cssMatch[1];
    if (jsMatch) content.javascript = jsMatch[2] || jsMatch[1];
    
    // If no code blocks found, assume the entire response is HTML
    if (!htmlMatch && !cssMatch && !jsMatch) {
      content.html = response;
    }
    
    return content;
  };

  // Generate a descriptive name from the comment
  const generateNameFromComment = (comment) => {
    // Take first 5 words of the comment
    return comment.split(' ').slice(0, 5).join(' ') + '...';
  };

  // Filter creations based on search term
  const filterCreations = () => {
    if (!searchTerm) return creations;
    
    return creations.filter(creation => 
      creation.comment.toLowerCase().includes(searchTerm.toLowerCase()) ||
      creation.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  };

  // Initialize the app
  React.useEffect(() => {
    const initApp = async () => {
      setLoading(true);
      
      // Get comments from metadata
      const fetchedComments = await getCommentsFromMetadata();
      setComments(fetchedComments);
      
      // Process the comments (generate content if needed)
      await processComments(fetchedComments);
      
      setLoading(false);
    };
    
    initApp();
  }, []);

  // Subscribe to creations collection
  React.useEffect(() => {
    const unsubscribe = room.collection('creation').subscribe((fetchedCreations) => {
      setCreations(fetchedCreations);
    });
    
    return () => unsubscribe();
  }, []);

  // Creation card component
  const CreationCard = ({ creation }) => {
    const [expanded, setExpanded] = React.useState(false);
    const iframeRef = React.useRef(null);
    
    const combinedCode = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>${creation.css}</style>
      </head>
      <body>
        ${creation.html}
        <script>${creation.javascript}</script>
      </body>
      </html>
    `;
    
    React.useEffect(() => {
      if (iframeRef.current) {
        const iframe = iframeRef.current;
        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
        iframeDoc.open();
        iframeDoc.write(combinedCode);
        iframeDoc.close();
      }
    }, [combinedCode]);
    
    return (
      <div className="creation-container mb-4">
        <div className="creation-header">
          <h5>{creation.name}</h5>
          <button 
            className="btn btn-sm btn-outline-primary"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Hide Details' : 'Show Details'}
          </button>
        </div>
        
        <iframe 
          ref={iframeRef}
          className="creation-iframe"
          title={creation.name}
        ></iframe>
        
        {expanded && (
          <div className="creation-content">
            <div className="mb-3">
              <h6>Original Comment:</h6>
              <p>{creation.comment}</p>
            </div>
            
            <div className="mb-3">
              <h6>HTML:</h6>
              <pre className="p-2 bg-light"><code>{creation.html}</code></pre>
            </div>
            
            <div className="mb-3">
              <h6>CSS:</h6>
              <pre className="p-2 bg-light"><code>{creation.css}</code></pre>
            </div>
            
            <div className="mb-3">
              <h6>JavaScript:</h6>
              <pre className="p-2 bg-light"><code>{creation.javascript}</code></pre>
            </div>
            
            <div className="text-muted small">
              Generated: {new Date(creation.timestamp).toLocaleString()}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Filtered creations
  const filteredCreations = filterCreations();

  return (
    <div className="container">
      <div className="header">
        <h1>AI Comment Generator</h1>
        <p>Generating content from project comments by {creatorUsername}</p>
      </div>
      
      <div className="search-container">
        <input
          type="text"
          className="form-control"
          placeholder="Search by comment or name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>
      
      {isProcessingComments && (
        <div className="alert alert-info">
          Processing comments... This may take a moment as we generate content.
        </div>
      )}
      
      {loading ? (
        <div className="loading-container">
          <div className="spinner"></div>
          <span className="ms-2">Loading...</span>
        </div>
      ) : filteredCreations.length > 0 ? (
        <div className="creations-grid">
          {filteredCreations.map((creation) => (
            <CreationCard 
              key={creation.id} 
              creation={creation} 
            />
          ))}
        </div>
      ) : (
        <div className="no-results">
          <h4>No creations found</h4>
          <p>
            {comments.length === 0 
              ? "No comments were found in the project metadata." 
              : "No creations match your search criteria."}
          </p>
        </div>
      )}
    </div>
  );
};

// Render the app
ReactDOM.createRoot(document.getElementById('app')).render(<App />);