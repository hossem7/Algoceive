import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Home } from './routes/Home'
import { Layout } from './routes/Layout'
import { Learn } from './routes/Learn'
import { NotFound } from './routes/NotFound'
import { Practice } from './routes/Practice'
import { Problem } from './routes/Problem'
import { Topic } from './routes/Topic'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="learn" element={<Learn />} />
          <Route path="learn/:slug" element={<Topic />} />
          <Route path="problems" element={<Practice />} />
          <Route path="problems/:slug" element={<Problem />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
