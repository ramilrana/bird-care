declare const server: {
  fetch(request: Request, env: object): Promise<Response>
  scheduled(event: unknown, env: object): Promise<void>
}
export default server
