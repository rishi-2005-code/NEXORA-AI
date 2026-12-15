"""Optional ROS 2 visualization only: publish a supplied simulated grid route once.
No robot control topics, navigation goals, hardware connections or motion commands.
Run only in an isolated ROS_DOMAIN_ID with fictional route JSON on stdin.
"""
import json
import sys

def route_points(payload):
    if payload.get("simulationOnly") is not True or payload.get("robotCommandSent") is not False:
        raise ValueError("Fictional simulation output required")
    route = payload.get("route")
    if not isinstance(route, list) or len(route) > 400:
        raise ValueError("Invalid path")
    for point in route:
        if not isinstance(point, list) or len(point) != 2 or any(type(v) is not int or not 0 <= v < 20 for v in point):
            raise ValueError("Invalid coordinate")
    return route

def main():
    import rclpy
    from nav_msgs.msg import Path
    from geometry_msgs.msg import PoseStamped
    from rclpy.qos import QoSProfile, DurabilityPolicy
    points = route_points(json.loads(sys.stdin.read(32768)))
    rclpy.init()
    node = rclpy.create_node("nexora_demo_path")
    pub = node.create_publisher(Path, "/nexora/demo/visualization_path", QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL))
    message = Path()
    message.header.frame_id = "nexora_demo_grid"
    message.header.stamp = node.get_clock().now().to_msg()
    for x, y in points:
        pose = PoseStamped()
        pose.header = message.header
        pose.pose.position.x = float(x)
        pose.pose.position.y = float(y)
        pose.pose.orientation.w = 1.0
        message.poses.append(pose)
    pub.publish(message)
    rclpy.spin_once(node, timeout_sec=1.0)
    node.destroy_node()
    rclpy.shutdown()

if __name__ == "__main__":
    main()
