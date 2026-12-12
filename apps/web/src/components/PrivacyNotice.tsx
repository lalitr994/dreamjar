export function PrivacyNotice() {
  return (
    <details className="privacy">
      <summary>Your dreams stay private</summary>
      <p>
        Dreams are private by default. Only you can see them. Nothing is shared unless you export a
        story card yourself, and you can hide the dream text when you do.
      </p>
      <p>
        To make the storybook, your dream text is sent to an AI service to write the story and draw
        the pictures. It isn’t used to identify you. You can delete any dream at any time.
      </p>
      <p>
        <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a>
      </p>
    </details>
  );
}
