import { Component } from "react";
import { Alert } from "./Alert.jsx";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="p-4 my-2">
          <Alert
            type="error"
            title={this.props.title || "Map Display Error"}
            message={this.state.error?.message || "An error occurred loading this component."}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
